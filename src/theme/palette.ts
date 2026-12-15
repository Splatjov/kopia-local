import type { Accent } from "./preferences";

type Rgb = [number, number, number];
export type HexColor = `#${string}`;
export type RgbaColor = `rgba(${number}, ${number}, ${number}, ${number})`;

function rgb(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function hex([r, g, b]: Rgb): HexColor {
  return `#${[r, g, b].map((part) => Math.round(part).toString(16).padStart(2, "0")).join("")}`.toUpperCase() as HexColor;
}

/** Mix `from` towards `to`; `amount` 0 keeps `from`, 1 gives `to`. */
export function mix(from: string, to: string, amount: number): HexColor {
  const a = rgb(from),
    b = rgb(to);
  return hex([0, 1, 2].map((index) => a[index]! + (b[index]! - a[index]!) * amount) as Rgb);
}

export function withAlpha(color: string, alpha: number): RgbaColor {
  const [r, g, b] = rgb(color);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Light-mode accent sets. Dark-mode sets are derived so every accent keeps its contrast. */
const lightAccents: Record<
  Accent,
  { accent: HexColor; pressed: HexColor; deep: HexColor; marker: HexColor; wash: HexColor; line: HexColor }
> = {
  blue: { accent: "#2F6BFF", pressed: "#1B4FD8", deep: "#153FB0", marker: "#BBD5FF", wash: "#E5EEFF", line: "#89ABF0" },
  violet: {
    accent: "#6F4BE8",
    pressed: "#5633CF",
    deep: "#4626AE",
    marker: "#D6C8FF",
    wash: "#EFEAFF",
    line: "#A995F2",
  },
  green: {
    accent: "#11875F",
    pressed: "#0B6E4C",
    deep: "#08583D",
    marker: "#B4E5D2",
    wash: "#E2F5EE",
    line: "#79C7AA",
  },
  amber: {
    accent: "#C76A0A",
    pressed: "#A85707",
    deep: "#8A4705",
    marker: "#F7D9A9",
    wash: "#FFF1DC",
    line: "#E2AE6C",
  },
  rose: { accent: "#D6336C", pressed: "#B8245A", deep: "#961B49", marker: "#F8C4D6", wash: "#FDEAF1", line: "#EB93B2" },
  teal: { accent: "#0E8C9E", pressed: "#0A7383", deep: "#075C69", marker: "#AEE2EA", wash: "#E1F5F8", line: "#72C4D1" },
};

export const accentSwatches: Record<Accent, HexColor> = Object.fromEntries(
  Object.entries(lightAccents).map(([name, set]) => [name, set.accent]),
) as Record<Accent, HexColor>;

const lightNeutrals: Record<string, HexColor> & {
  paper: HexColor;
  surface: HexColor;
  ink: HexColor;
  muted: HexColor;
  line: HexColor;
  lineStrong: HexColor;
  faint: HexColor;
  metaOnMarker: HexColor;
  divider: HexColor;
  error: HexColor;
  errorWash: HexColor;
  success: HexColor;
  successWash: HexColor;
  warning: HexColor;
  camera: HexColor;
} = {
  paper: "#F4F6FB",
  surface: "#FFFFFF",
  ink: "#111C33",
  muted: "#5B6B82",
  line: "#C7D3E6",
  lineStrong: "#C7D3E6",
  faint: "#8D9CB2",
  metaOnMarker: "#4A5A75",
  divider: "#EDF1F9",
  error: "#B42318",
  errorWash: "#FBE1E1",
  success: "#087A55",
  successWash: "#DDF3E6",
  warning: "#C2410C",
  camera: "#07101F",
};

const darkNeutrals: typeof lightNeutrals = {
  paper: "#0D121C",
  surface: "#161E2D",
  ink: "#E9EEF8",
  muted: "#9DAAC0",
  line: "#2E3B53",
  lineStrong: "#3A4964",
  faint: "#6E7C94",
  metaOnMarker: "#BAC6DA",
  divider: "#222C3F",
  error: "#FF7A6E",
  errorWash: "#3A1F25",
  success: "#3CCB8F",
  successWash: "#173328",
  warning: "#FB923C",
  camera: "#05080F",
};

export function buildPalette(accent: Accent, dark: boolean) {
  const set = lightAccents[accent];
  const neutrals = dark ? darkNeutrals : lightNeutrals;
  const tone = dark
    ? {
        blue: mix(set.accent, "#FFFFFF", 0.22),
        bluePressed: mix(set.accent, "#FFFFFF", 0.08),
        blueDeep: set.pressed,
        marker: mix(set.accent, neutrals.surface, 0.66),
        blueWash: mix(set.accent, neutrals.paper, 0.84),
        blueLine: mix(set.accent, neutrals.surface, 0.42),
      }
    : {
        blue: set.accent,
        bluePressed: set.pressed,
        blueDeep: set.deep,
        marker: set.marker,
        blueWash: set.wash,
        blueLine: set.line,
      };
  return {
    ...neutrals,
    ...tone,
    onAccent: "#FFFFFF" as HexColor,
    tabBar: withAlpha(neutrals.surface, 0.94),
    sheet: withAlpha(neutrals.surface, dark ? 0.97 : 0.96),
    scrim: dark ? withAlpha("#000000", 0.55) : withAlpha("#101E38", 0.28),
    shadow: dark ? withAlpha("#000000", 0.5) : withAlpha("#101E38", 0.18),
  };
}

export type Palette = ReturnType<typeof buildPalette>;
