import type { ReactNode } from "react";
import { FlexWidget, TextWidget } from "react-native-android-widget";
import { fallbackTheme } from "@/widgets/theme";
import type { WidgetPalette, WidgetTheme } from "@/widgets/types";

export type Size = { width: number; height: number };
type ColorProp = `#${string}` | `rgba(${number}, ${number}, ${number}, ${number})`;

export function paletteOf(theme: WidgetTheme | undefined): WidgetPalette {
  const chosen = theme ?? fallbackTheme;
  return chosen.isDark ? chosen.dark : chosen.light;
}

export const c = (value: string) => value as ColorProp;

export function Card({ palette, uri, children }: { palette: WidgetPalette; uri: string; children: ReactNode }) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri }}
      style={{
        height: "match_parent",
        width: "match_parent",
        flexDirection: "column",
        backgroundColor: c(palette.background),
        borderRadius: 24,
        padding: 14,
      }}
    >
      {children}
    </FlexWidget>
  );
}

export function Header({ palette, title, meta }: { palette: WidgetPalette; title: string; meta?: string }) {
  return (
    <FlexWidget style={{ flexDirection: "row", alignItems: "center", width: "match_parent", marginBottom: 8 }}>
      <FlexWidget
        style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c(palette.accent), marginRight: 7 }}
      />
      <TextWidget
        text={title.toUpperCase()}
        style={{ color: c(palette.muted), fontSize: 11, letterSpacing: 0.08, fontWeight: "600" }}
      />
      <FlexWidget style={{ flex: 1 }} />
      {meta ? <TextWidget text={meta} style={{ color: c(palette.muted), fontSize: 11 }} /> : null}
    </FlexWidget>
  );
}

export function Pill({ palette, text, strong = false }: { palette: WidgetPalette; text: string; strong?: boolean }) {
  return (
    <FlexWidget
      style={{
        backgroundColor: c(strong ? palette.accent : palette.marker),
        borderRadius: 999,
        paddingHorizontal: 9,
        paddingVertical: 3,
        marginRight: 9,
      }}
    >
      <TextWidget
        text={text}
        style={{ color: c(strong ? palette.onAccent : palette.ink), fontSize: 12, fontWeight: "700" }}
      />
    </FlexWidget>
  );
}

export function Row({ children, last = false }: { children: ReactNode; last?: boolean }) {
  return (
    <FlexWidget
      style={{ flexDirection: "row", alignItems: "center", width: "match_parent", marginBottom: last ? 0 : 7 }}
    >
      {children}
    </FlexWidget>
  );
}

export function Grow() {
  return <FlexWidget style={{ flex: 1 }} />;
}

export function Button({ palette, label, uri }: { palette: WidgetPalette; label: string; uri: string }) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri }}
      style={{
        backgroundColor: c(palette.accent),
        borderRadius: 999,
        paddingVertical: 8,
        paddingHorizontal: 16,
        alignItems: "center",
      }}
    >
      <TextWidget text={label} style={{ color: c(palette.onAccent), fontSize: 13, fontWeight: "700" }} />
    </FlexWidget>
  );
}

export function rowsFor(size: Size | undefined, compact: number, tall: number, rowHeight = 26, chrome = 60): number {
  if (!size) return compact;
  return Math.max(1, Math.min(tall, Math.floor((size.height - chrome) / rowHeight)));
}
