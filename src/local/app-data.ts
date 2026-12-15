export const noticeKey = "kopia-local.notice-accepted.v1";
export const currentNotice = "privacy-v2";
export const bumpKey = "kopia-local.bump.v1";
const resetPending = "clear-local-data";

export const vaultKeys = {
  account: "kopia-local.account.v1",
  campusnet: "kopia-local.campusnet.v1",
  moodle: "kopia-local.moodle.v1",
  identity: "kopia-local.identity.v1",
  retiredWallet: "kopia-local.secanda.v1",
};

type Storage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  getAllKeys(): Promise<string[]>;
  removeItem(key: string): Promise<void>;
};

// Invalidate consent first. Restart before erasing so a late network response,
// queued cache write or mounted provider cannot restore the old session.
export async function requestReset(storage: Storage, reload: () => Promise<void>, revoke?: () => Promise<void>) {
  // Keep the session available for another attempt if the server is offline.
  if (revoke) await revoke();
  await storage.setItem(noticeKey, resetPending);
  await reload();
}

export async function readNotice(storage: Storage, clearPrivateData: () => Promise<void>) {
  const value = await storage.getItem(noticeKey);
  if (value !== resetPending) return value === currentNotice;

  await clearPrivateData();
  // Web storage may be shared with unrelated apps on the same origin.
  for (const key of await storage.getAllKeys()) {
    if (key !== noticeKey && /^(?:kopia-local|kopia|campusplus|campusnet)\./u.test(key)) {
      await storage.removeItem(key);
    }
  }
  // An interruption or failed deletion must leave a retryable reset, not a login screen.
  await storage.removeItem(noticeKey);
  return false;
}

// Save the user's choice before unblocking the providers that read it.
export async function acceptPrivacy(storage: Storage, allowBump: boolean) {
  await storage.setItem(bumpKey, allowBump ? "on" : "off");
  await storage.setItem(noticeKey, currentNotice);
}
