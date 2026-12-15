import { themeStorage } from "./theme-storage";

export const ACCENTS = ["blue", "violet", "green", "amber", "rose", "teal"] as const;
export type Accent = (typeof ACCENTS)[number];
export type AppearanceMode = "system" | "light" | "dark";
export type ThemePreference = { accent: Accent; appearance: AppearanceMode };

const KEY = "kopia-local.theme.v1";
export const defaultThemePreference: ThemePreference = { accent: "blue", appearance: "system" };

function parse(raw: string | null): ThemePreference {
  try {
    const value = JSON.parse(raw ?? "null") as Partial<ThemePreference> | null;
    return {
      accent: ACCENTS.includes(value?.accent as Accent) ? (value!.accent as Accent) : defaultThemePreference.accent,
      appearance:
        value?.appearance === "light" || value?.appearance === "dark" || value?.appearance === "system"
          ? value.appearance
          : defaultThemePreference.appearance,
    };
  } catch {
    return defaultThemePreference;
  }
}

/** Read synchronously: the first frame should use the saved theme. */
export function readThemePreference(): ThemePreference {
  try {
    return parse(themeStorage.read(KEY));
  } catch {
    return defaultThemePreference;
  }
}

export function writeThemePreference(value: ThemePreference): void {
  themeStorage.write(KEY, JSON.stringify(value));
}
