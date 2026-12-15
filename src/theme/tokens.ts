import { useSyncExternalStore } from "react";
import { Appearance, Platform } from "react-native";
import { buildPalette } from "./palette";
import { readThemePreference, writeThemePreference, type ThemePreference } from "./preferences";

function font(name: string) {
  return Platform.OS === "web" ? `${name}, ui-sans-serif, system-ui, sans-serif` : name;
}

function buildTheme(preference: ThemePreference, isDark: boolean) {
  const activeTheme = { ...preference, isDark };
  const colors = buildPalette(preference.accent, isDark);

  const accents = {
    blue: {
      background: colors.blueWash,
      marker: colors.marker,
      ink: isDark ? colors.blue : colors.bluePressed,
    },
    violet: isDark
      ? { background: "#241B3D", marker: "#3B2C66", ink: "#C9B8FF" }
      : { background: "#F0EAFF", marker: "#D9C8FF", ink: "#6342AD" },
    green: isDark
      ? { background: "#132D25", marker: "#1F4A3C", ink: "#8EE0C0" }
      : { background: "#E3F5EE", marker: "#B7E5D5", ink: "#08664F" },
    amber: isDark
      ? { background: "#33240F", marker: "#523A16", ink: "#F6C27A" }
      : { background: "#FFF0D8", marker: "#F9DBA7", ink: "#854B0D" },
  } as const;

  return { activeTheme, isDark, colors, accents };
}

type Theme = ReturnType<typeof buildTheme>;
function resolveDark({ appearance }: ThemePreference) {
  return appearance === "system" ? Appearance.getColorScheme() === "dark" : appearance === "dark";
}
const initial = readThemePreference();
let current = buildTheme(initial, resolveDark(initial));
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function getTheme() {
  return current;
}
export function useTheme() {
  return useSyncExternalStore(subscribe, getTheme, getTheme);
}

function publish(preference: ThemePreference) {
  const dark = resolveDark(preference);
  if (
    current.activeTheme.accent === preference.accent &&
    current.activeTheme.appearance === preference.appearance &&
    current.isDark === dark
  )
    return;
  current = buildTheme(preference, dark);
  listeners.forEach((listener) => listener());
}

function nativeAppearance({ appearance }: ThemePreference) {
  if (Platform.OS !== "web") Appearance.setColorScheme(appearance === "system" ? "unspecified" : appearance);
}
export function watchAppearance() {
  nativeAppearance(current.activeTheme);
  const refresh = () => {
    const { accent, appearance } = current.activeTheme;
    if (appearance === "system") publish({ accent, appearance });
  };
  const sub = Appearance.addChangeListener(refresh);
  refresh();
  return () => sub.remove();
}

export function applyTheme(preference: ThemePreference) {
  writeThemePreference(preference);
  if (preference.appearance !== current.activeTheme.appearance) nativeAppearance(preference);
  publish(preference);
}

// Share the same styles across all mounted rows and release unused palettes.
export function themed<T>(create: (theme: Theme) => T) {
  const cache = new WeakMap<Theme, T>();
  return function useThemed() {
    const theme = useTheme();
    if (!cache.has(theme)) cache.set(theme, create(theme));
    return cache.get(theme)!;
  };
}

export const fonts = {
  regular: font("WorkSans_400Regular"),
  medium: font("WorkSans_500Medium"),
  semibold: font("WorkSans_600SemiBold"),
  serif: font("Spectral_400Regular_Italic"),
} as const;

export const spacing = {
  page: 26,
  screenGutter: 16,
  screenTop: 16,
  sectionGap: 12,
  touchTarget: 48,
  xs: 6,
  sm: 10,
  md: 14,
  lg: 22,
  xl: 30,
} as const;

export const radii = {
  button: 14,
  card: 20,
  small: 12,
  pill: 999,
} as const;
