export const themeStorage = {
  read: (key: string) => (typeof window === "undefined" ? null : window.localStorage.getItem(key)),
  write: (key: string, value: string) => window.localStorage.setItem(key, value),
};
