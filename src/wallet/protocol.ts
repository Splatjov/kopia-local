import {
  httpsUrl,
  serverOrigin,
  type WalletSnapshot,
  type PaymentReceipt,
  type CampusCardLayout,
  type CardValidation,
  type WalletSession,
} from "./types";

export class WalletAuthorizationExpiredError extends Error {}
export const redirectUri = "constructors://";
const unknownPayment = "Could not confirm payment. Do not retry until you check the terminal or your activity.";
type Envelope = { data: unknown; sessionToken?: string; user?: WalletSession["user"] };
type RequestOptions = { body?: unknown; session?: WalletSession; signal?: AbortSignal; remove?: boolean };
const errors: Record<string, string> = {
  PAYMENT_ALREADY_PROCESSED: "This QR code was already processed.",
  INVALID_TERMINAL_QR: "Invalid terminal QR code.",
  PAYMENT_EXPIRED: "The terminal session has expired.",
  PAYMENT_REJECTED: "The payment was rejected.",
  PAYMENT_ABORTED: "The operation was aborted.",
  PAYMENT_RESULT_UNKNOWN: unknownPayment,
  SHARED_PAYMENT_RESULT_UNKNOWN: unknownPayment,
  BALANCE_SHARE_UNAVAILABLE: "This balance share is no longer available.",
  BALANCE_SHARE_NOT_FOUND: "This balance share is no longer available.",
  BALANCE_OWNER_RECONNECT_REQUIRED: "The owner needs to reconnect their wallet.",
  WALLET_FRIEND_NOT_FOUND: "That wallet is no longer connected.",
  CARD_NOT_FOUND: "Card not found.",
};
export function walletTransport(fetcher: typeof fetch) {
  return async function request(origin: string, path: string, options: RequestOptions = {}): Promise<Envelope> {
    const { body, session, signal, remove } = options;
    const server = serverOrigin(origin);
    if (session && session.serverUrl !== server) throw new Error("Payment server changed. Reconnect your wallet.");
    const url = server + "/v1/wallet/" + path;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    if (signal?.aborted) cancel();
    signal?.addEventListener("abort", cancel, { once: true });
    const payment = path === "pay" || path.endsWith("/pay");
    const timer = setTimeout(cancel, payment ? 340000 : remove && path === "session" ? 12000 : 60000);
    try {
      const response = await fetcher(url, {
        method: remove ? "DELETE" : body ? "POST" : "GET",
        headers: {
          Accept: "application/json",
          ...(body ? { "Content-Type": "application/json" } : {}),
          ...(session ? { Authorization: "Bearer " + session.sessionToken } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        credentials: "omit",
        redirect: "error",
        signal: controller.signal,
      }).catch(() => {
        throw new Error(
          payment ? unknownPayment : "Cannot reach this payment server. Check the address and connection.",
        );
      });
      if (response.redirected || (response.url && response.url !== url))
        throw new Error("Payment server redirects are not supported.");
      if (response.status === 401 && session)
        throw new WalletAuthorizationExpiredError("Your wallet session expired. Reconnect in Settings.");
      if (remove && response.status === 204) return { data: null };
      if (remove && path === "session" && response.ok) throw new Error("Unconfirmed sign-out.");
      const invalid = () => new Error(payment ? unknownPayment : "Incompatible payment server response.");
      if (
        !response.headers.get("content-type")?.includes("application/json") ||
        Number(response.headers.get("content-length")) > 16_000_000
      )
        throw invalid();
      const value = await response.json().catch(() => null);
      if (!response.ok) {
        const code = value?.error?.code;
        throw new Error(
          typeof code === "string" && Object.hasOwn(errors, code)
            ? errors[code]
            : payment
              ? unknownPayment
              : "The payment server rejected this request.",
        );
      }
      if (
        !value ||
        typeof value !== "object" ||
        !("data" in value) ||
        (session && value.sessionToken !== session.sessionToken)
      )
        throw invalid();
      return value;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
    }
  };
}
export function parseConfig(value: unknown) {
  const config = value as { version: number; clientId: string; authorizationEndpoint: string; scopes: string[] };
  if (
    config?.version !== 1 ||
    typeof config.clientId !== "string" ||
    !config.clientId.trim() ||
    typeof config.authorizationEndpoint !== "string" ||
    !Array.isArray(config.scopes) ||
    !config.scopes.every((s) => typeof s === "string" && /^[\w.:-]+$/.test(s))
  )
    throw new Error("This server does not support wallet API v1.");
  return {
    authorizationEndpoint: httpsUrl(config.authorizationEndpoint).href,
    clientId: config.clientId,
    scopes: config.scopes,
  };
}
function strings(...values: unknown[]) {
  return values.every((v) => typeof v === "string");
}
export function parseWallet(value: unknown): WalletSnapshot {
  const wallet = value as WalletSnapshot;
  if (
    !Array.isArray(wallet?.accounts) ||
    !wallet.accounts.every(
      (a) =>
        a &&
        strings(a.id, a.affiliationName, a.currency) &&
        /^[A-Z]{3}$/.test(a.currency) &&
        Number.isFinite(a.balance) &&
        typeof a.hidesBalance === "boolean" &&
        Array.isArray(a.activities) &&
        a.activities.every(
          (t) =>
            t &&
            strings(t.id, t.title) &&
            Number.isFinite(t.amount) &&
            Number.isFinite(t.date) &&
            (t.paymentId === undefined || typeof t.paymentId === "string") &&
            (t.category === undefined || typeof t.category === "string"),
        ),
    ) ||
    (wallet.terminalPayments !== undefined &&
      (!Array.isArray(wallet.terminalPayments) ||
        wallet.terminalPayments.length > 500 ||
        !wallet.terminalPayments.every(
          (t) =>
            t &&
            strings(t.paymentId, t.merchant, t.currency) &&
            t.paymentId.trim().length > 0 &&
            /^[A-Z]{3}$/.test(t.currency) &&
            Number.isSafeInteger(t.paidAt) &&
            t.paidAt > 0 &&
            t.paidAt <= 8640000000000000 &&
            (t.outcome === "paid" || t.outcome === "completed") &&
            (t.amount === undefined || (Number.isFinite(t.amount) && t.amount >= 0)),
        ))) ||
    (wallet.cards !== undefined &&
      (!Array.isArray(wallet.cards) ||
        !wallet.cards.every(
          (card) =>
            card &&
            strings(card.id, card.number, card.affiliation) &&
            Object.values(card).every((v) => typeof v === "string"),
        )))
  )
    throw new Error("Invalid wallet data.");
  return wallet;
}
export function parseReceipt(value: unknown): PaymentReceipt {
  const receipt = value as PaymentReceipt;
  if (
    !receipt ||
    !strings(receipt.paymentId, receipt.merchant, receipt.currency, receipt.reference) ||
    !/^[A-Z]{3}$/.test(receipt.currency) ||
    !["paid", "completed"].includes(receipt.outcome) ||
    !Number.isFinite(receipt.paidAt) ||
    (receipt.amount !== undefined && !Number.isFinite(receipt.amount)) ||
    typeof receipt.detailAvailable !== "boolean"
  )
    throw new Error(unknownPayment);
  return receipt;
}
export function parseLayout(value: unknown) {
  const layout = value as CampusCardLayout;
  if (
    !layout ||
    typeof layout !== "object" ||
    !Object.values(layout).every(
      (img) =>
        img &&
        typeof img.uri === "string" &&
        img.uri.startsWith("data:image/png;base64,") &&
        img.width > 0 &&
        img.height > 0 &&
        img.width <= 8192 &&
        img.height <= 8192 &&
        Number.isFinite(img.updatedAt),
    )
  )
    throw new Error("Invalid card image.");
  return layout;
}
export function parseValidation(value: unknown) {
  const check = value as CardValidation;
  if (
    !check ||
    typeof check.valid !== "boolean" ||
    !["active", "expired", "notYetValid", "needsActivation", "inactive"].includes(check.status) ||
    check.valid !== (check.status === "active") ||
    !Number.isFinite(check.checkedAt)
  )
    throw new Error("Invalid card status.");
  return check;
}
