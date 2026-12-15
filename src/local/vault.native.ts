import * as SecureStore from "expo-secure-store";

// SecureStore keeps each value in the iOS Keychain or the Android Keystore.
// Values are split into chunks because some platform versions reject large items.
const CHUNK_SIZE = 1_800;
const OPTIONS = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
} as const;

async function clear(key: string): Promise<void> {
  const count = Number(await SecureStore.getItemAsync(`${key}.n`)) || 0;
  // Keep the chunk count until every deletion succeeds, so a failed reset can retry.
  await Promise.all(Array.from({ length: count }, (_, index) => SecureStore.deleteItemAsync(`${key}.${index}`)));
  await SecureStore.deleteItemAsync(`${key}.n`);
}

export const vault = {
  async read<T>(key: string): Promise<T | null> {
    const count = Number(await SecureStore.getItemAsync(`${key}.n`)) || 0;
    if (!count) return null;
    const parts = await Promise.all(
      Array.from({ length: count }, (_, index) => SecureStore.getItemAsync(`${key}.${index}`)),
    );
    if (parts.some((part) => part === null)) return null;
    try {
      return JSON.parse(parts.join("")) as T;
    } catch {
      return null;
    }
  },
  async write(key: string, value: unknown): Promise<void> {
    const text = JSON.stringify(value);
    const chunks = Math.max(1, Math.ceil(text.length / CHUNK_SIZE));
    const previous = Number(await SecureStore.getItemAsync(`${key}.n`)) || 0;
    for (let index = 0; index < chunks; index += 1) {
      await SecureStore.setItemAsync(
        `${key}.${index}`,
        text.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE),
        OPTIONS,
      );
    }
    await SecureStore.setItemAsync(`${key}.n`, String(chunks), OPTIONS);
    for (let index = chunks; index < previous; index += 1) {
      await SecureStore.deleteItemAsync(`${key}.${index}`).catch(() => undefined);
    }
  },
  clear,
};
