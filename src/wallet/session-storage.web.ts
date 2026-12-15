import { isWalletSession, type WalletSession } from "./types";

const KEY = "kopia.wallet.session.v1";
// CampusNet username associated with this session.
const OWNER_KEY = "kopia.wallet.owner.v1";

export async function loadWalletSession(): Promise<WalletSession | null> {
  const value = globalThis.sessionStorage?.getItem(KEY);
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (isWalletSession(parsed)) return parsed;
    throw new Error("Invalid Wallet session.");
  } catch {
    globalThis.sessionStorage?.removeItem(KEY);
    return null;
  }
}

export async function saveWalletSession(session: WalletSession): Promise<void> {
  globalThis.sessionStorage?.setItem(KEY, JSON.stringify(session));
}

export async function clearWalletSession(): Promise<void> {
  globalThis.sessionStorage?.removeItem(KEY);
  globalThis.sessionStorage?.removeItem(OWNER_KEY);
}

export async function loadWalletOwner(): Promise<string | null> {
  return globalThis.sessionStorage?.getItem(OWNER_KEY) ?? null;
}

export async function saveWalletOwner(username: string): Promise<void> {
  globalThis.sessionStorage?.setItem(OWNER_KEY, username);
}
