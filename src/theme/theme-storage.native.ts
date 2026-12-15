import Storage from "expo-sqlite/kv-store";

export const themeStorage = {
  read: (key: string) => Storage.getItemSync(key),
  write: (key: string, value: string) => Storage.setItemSync(key, value),
};
