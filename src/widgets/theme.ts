import { buildPalette } from "@/theme/palette";
import { getTheme } from "@/theme/tokens";
import type { WidgetPalette, WidgetTheme } from "./types";

function palette(dark: boolean, { accent }: ReturnType<typeof getTheme>["activeTheme"]): WidgetPalette {
  const colors = buildPalette(accent, dark);
  return {
    background: colors.surface,
    surface: colors.paper,
    ink: colors.ink,
    muted: colors.muted,
    accent: colors.blue,
    onAccent: colors.onAccent,
    marker: colors.marker,
    line: colors.divider,
    success: colors.success,
    warning: colors.warning,
  };
}

/** The app's accent colour in both appearances, so widgets match the app. */
export function widgetTheme(activeTheme = getTheme().activeTheme): WidgetTheme {
  return { light: palette(false, activeTheme), dark: palette(true, activeTheme), isDark: activeTheme.isDark };
}

export const fallbackTheme: WidgetTheme = widgetTheme();
