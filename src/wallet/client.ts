import type { BalanceShareGrant, BalanceShareMode, WalletFriend } from "./types";
import * as AuthSession from "expo-auth-session";
import { randomUUID } from "expo-crypto";
import * as WebBrowser from "expo-web-browser";
import { Alert, Platform } from "react-native";
import { currentTransport } from "@/engine/runtime";
import { isWalletSession, serverOrigin, type WalletSession } from "./types";
import {
  parseConfig,
  parseLayout,
  parseReceipt,
  parseValidation,
  parseWallet,
  redirectUri,
  walletTransport,
} from "./protocol";
export { WalletAuthorizationExpiredError } from "./protocol";

WebBrowser.maybeCompleteAuthSession();
const request = walletTransport(currentTransport());
function confirmLogin(server: string, login: string) {
  return new Promise<boolean>((resolve) =>
    Alert.alert(
      "Confirm wallet sign-in",
      "Payment server\n" +
        server +
        "\n\nSign-in website\n" +
        login +
        "\n\nContinue only if you recognize both addresses. Never enter your CampusNet password on an unfamiliar website.",
      [
        { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
        { text: "Continue", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );
}
export async function linkWallet(address: string, email: string): Promise<WalletSession> {
  if (Platform.OS === "web") throw new Error("Use the iOS or Android app to connect a payment server.");
  const serverUrl = serverOrigin(address);
  const hint = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(hint)) throw new Error("Enter your wallet email.");
  const config = parseConfig((await request(serverUrl, "config")).data);
  if (!(await confirmLogin(serverUrl, new URL(config.authorizationEndpoint).origin)))
    throw new Error("Sign-in cancelled.");
  const auth = new AuthSession.AuthRequest({
    clientId: config.clientId,
    responseType: AuthSession.ResponseType.Code,
    redirectUri,
    scopes: config.scopes,
    usePKCE: true,
    codeChallengeMethod: AuthSession.CodeChallengeMethod.S256,
    prompt: AuthSession.Prompt.Login,
    extraParams: { customPrompt: "login", login_hint: hint, email: hint },
  });
  const result = await auth.promptAsync({ authorizationEndpoint: config.authorizationEndpoint });
  if (result.type === "cancel" || result.type === "dismiss") throw new Error("Sign-in cancelled.");
  if (result.type !== "success" || !result.params.code || !auth.codeVerifier) throw new Error("Wallet sign-in failed.");
  const response = await request(serverUrl, "link", {
    body: { code: result.params.code, codeVerifier: auth.codeVerifier, redirectUri, email: hint },
  });
  const session = {
    serverUrl,
    connectionId: randomUUID(),
    sessionToken: response.sessionToken,
    user: (response.data as { user: unknown })?.user,
  };
  if (!isWalletSession(session)) throw new Error("Invalid wallet session.");
  return session;
}
function updated(session: WalletSession, user?: WalletSession["user"]) {
  if (!user) return session;
  const changed = { ...session, user };
  if (!isWalletSession(changed) || user.id !== session.user.id)
    throw new Error("Wallet account changed. Please reconnect.");
  return changed;
}
export async function fetchWallet(session: WalletSession) {
  const result = await request(session.serverUrl, "wallet", { session });
  return { session: updated(session, result.user), wallet: parseWallet(result.data) };
}
export async function completeWalletPayment(session: WalletSession, qrPayload: string, signal?: AbortSignal) {
  const result = await request(session.serverUrl, "pay", { session, body: { qrPayload }, signal });
  return { session, receipt: parseReceipt(result.data) };
}
export async function recoverWalletPaymentDetail(session: WalletSession, id: string, signal?: AbortSignal) {
  const result = await request(session.serverUrl, "payments/" + encodeURIComponent(id) + "/detail", {
    session,
    signal,
  });
  return { session, receipt: parseReceipt(result.data) };
}
export async function revokeWallet(session: WalletSession) {
  await request(session.serverUrl, "session", { session, remove: true });
}
export async function fetchCampusCardLayout(session: WalletSession, cardId: string, signal?: AbortSignal) {
  return parseLayout(
    (await request(session.serverUrl, "cards/" + encodeURIComponent(cardId) + "/layout", { session, signal })).data,
  );
}
export async function updateWalletName(session: WalletSession, firstName: string, lastName: string) {
  const result = await request(session.serverUrl, "profile/name", { session, body: { firstName, lastName } });
  return { session: updated(session, result.user), wallet: parseWallet((result.data as { wallet: unknown })?.wallet) };
}
export async function validateCampusCard(session: WalletSession, cardId: string, signal?: AbortSignal) {
  return parseValidation(
    (await request(session.serverUrl, "cards/" + encodeURIComponent(cardId) + "/validation", { session, signal })).data,
  );
}

export async function fetchWalletFriends(session: WalletSession): Promise<WalletFriend[]> {
  const { data } = await request(session.serverUrl, "friends", { session });
  if (
    !Array.isArray(data) ||
    !data.every(
      (person) =>
        person &&
        typeof person.id === "string" &&
        typeof person.fullName === "string" &&
        typeof person.emailHint === "string",
    )
  )
    throw new Error("Invalid wallet directory.");
  return data;
}
export async function createBalanceShare(session: WalletSession, recipientId: string, mode: BalanceShareMode) {
  await request(session.serverUrl, "balance-shares", { session, body: { recipientId, mode } });
}
export async function fetchBalanceShares(
  session: WalletSession,
  direction: "incoming" | "outgoing",
): Promise<BalanceShareGrant[]> {
  const { data } = await request(session.serverUrl, "balance-shares/" + direction, { session });
  if (
    !Array.isArray(data) ||
    !data.every(
      (grant) =>
        grant &&
        typeof grant.id === "string" &&
        /^[\w-]{1,128}$/.test(grant.id) &&
        typeof grant.ownerName === "string" &&
        typeof grant.recipientName === "string" &&
        ["once", "day", "week", "month"].includes(grant.mode) &&
        Number.isFinite(grant.usedCount) &&
        Number.isFinite(Date.parse(grant.expiresAt)),
    )
  )
    throw new Error("Invalid shares from payment server.");
  return data;
}
export async function revokeBalanceShare(session: WalletSession, id: string) {
  await request(session.serverUrl, "balance-shares/" + encodeURIComponent(id), { session, remove: true });
}
export async function payWithBalanceShare(session: WalletSession, id: string, qrPayload: string, signal?: AbortSignal) {
  const { data } = await request(session.serverUrl, "balance-shares/" + encodeURIComponent(id) + "/pay", {
    session,
    body: { qrPayload },
    signal,
  });
  return { session, receipt: parseReceipt(data) };
}
