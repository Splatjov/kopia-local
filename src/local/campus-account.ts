import { CampusNetClient } from "@/engine/campusnet-client";
import { InvalidCredentialsError, SessionExpiredError } from "@/engine/errors";
import { KeyedSerialQueue } from "@/engine/keyed-serial-queue";
import { LoginAttemptGuard } from "@/engine/login-attempt-guard";
import { MoodleClient } from "@/engine/moodle-client";
import type { MoodleSessionPayload, SessionPayload } from "@/engine/session-payload";
import { vaultKeys } from "./app-data";
import { vault } from "./vault";

/**
 * The signed-in university account, held only on this device. The password is
 * kept in the device keychain so an expired CampusNet or Moodle session can be
 * renewed without asking again; signing out deletes it.
 */
type StoredAccount = {
  username: string;
  password: string;
  displayName?: string;
};

const { account: ACCOUNT_KEY, campusnet: CAMPUSNET_KEY, moodle: MOODLE_KEY } = vaultKeys;

/** Marks a session that lives on this device. Screens pass it back unchanged. */
export const DEVICE_SESSION = "device";

const operations = new KeyedSerialQueue();
const loginGuard = new LoginAttemptGuard();

async function guardedLogin(username: string, password: string): Promise<CampusNetClient> {
  loginGuard.begin(username);
  try {
    const client = await CampusNetClient.login(username, password);
    loginGuard.clear(username);
    return client;
  } catch (error) {
    if (error instanceof InvalidCredentialsError) loginGuard.recordFailure(username);
    else loginGuard.finish(username);
    throw error;
  }
}

async function storedAccount(): Promise<StoredAccount> {
  const account = await vault.read<StoredAccount>(ACCOUNT_KEY);
  if (!account?.username || !account.password) throw new SessionExpiredError();
  return account;
}

export async function signInOnDevice(username: string, password: string) {
  return operations.run("campusnet", async () => {
    const client = await guardedLogin(username, password);
    const user = client.user();
    await vault.write(ACCOUNT_KEY, {
      username,
      password,
      displayName: user.displayName,
    } satisfies StoredAccount);
    await vault.write(CAMPUSNET_KEY, client.sessionPayload());
    await vault.clear(MOODLE_KEY);
    return { ...user, username };
  });
}

export async function signOutOnDevice(): Promise<void> {
  await operations.run("campusnet", async () => {
    await Promise.allSettled([vault.clear(ACCOUNT_KEY), vault.clear(CAMPUSNET_KEY), vault.clear(MOODLE_KEY)]);
  });
}

/** Resume the saved CampusNet session (signing in once more if it expired), read, then save the session. */
export async function withCampusNet<T>(read: (client: CampusNetClient, account: StoredAccount) => Promise<T>) {
  return operations.run("campusnet", async () => {
    const account = await storedAccount();
    const saved = await vault.read<SessionPayload>(CAMPUSNET_KEY);
    let client: CampusNetClient;
    try {
      if (!saved) throw new SessionExpiredError();
      client = await CampusNetClient.resume(saved);
    } catch (error) {
      if (!(error instanceof SessionExpiredError)) throw error;
      client = await guardedLogin(account.username, account.password);
    }
    const data = await read(client, account);
    await vault.write(CAMPUSNET_KEY, client.sessionPayload());
    return data;
  });
}

export async function withMoodle<T>(read: (client: MoodleClient) => Promise<T>) {
  return operations.run("moodle", async () => {
    const account = await storedAccount();
    const saved = await vault.read<MoodleSessionPayload>(MOODLE_KEY);
    let client: MoodleClient;
    try {
      client = saved ? await MoodleClient.resume(saved) : await MoodleClient.login(account.username, account.password);
    } catch (error) {
      if (!(error instanceof SessionExpiredError)) throw error;
      await vault.clear(MOODLE_KEY);
      client = await MoodleClient.login(account.username, account.password);
    }
    const data = await read(client);
    await vault.write(MOODLE_KEY, client.sessionPayload());
    return data;
  });
}
