import * as SecureStore from "expo-secure-store";
import { isWalletSession, type WalletSession } from "./types";

const KEY = "kopia.wallet.session.v1";
// CampusNet username associated with this session.
const OWNER_KEY = "kopia.wallet.owner.v1";

export async function loadWalletSession(): Promise<WalletSession | null> {
  const value = await SecureStore.getItemAsync(KEY);
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (isWalletSession(parsed)) return parsed;
    throw new Error("Invalid Wallet session.");
  } catch {
    await SecureStore.deleteItemAsync(KEY);
    return null;
  }
}

export async function saveWalletSession(session: WalletSession): Promise<void> {
  await SecureStore.setItemAsync(KEY, JSON.stringify(session), {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function clearWalletSession(): Promise<void> {
  await Promise.all([SecureStore.deleteItemAsync(KEY), SecureStore.deleteItemAsync(OWNER_KEY)]);
}

export async function loadWalletOwner(): Promise<string | null> {
  return SecureStore.getItemAsync(OWNER_KEY);
}

export async function saveWalletOwner(username: string): Promise<void> {
  await SecureStore.setItemAsync(OWNER_KEY, username, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}
