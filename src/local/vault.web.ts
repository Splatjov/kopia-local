// The web build keeps secrets only for the lifetime of the tab.
const memory = new Map<string, string>();

export const vault = {
  async read<T>(key: string): Promise<T | null> {
    const value = memory.get(key);
    return value === undefined ? null : (JSON.parse(value) as T);
  },
  async write(key: string, value: unknown): Promise<void> {
    memory.set(key, JSON.stringify(value));
  },
  async clear(key: string): Promise<void> {
    memory.delete(key);
  },
};
