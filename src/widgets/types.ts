/**
 * Colours a widget draws with. iOS picks the light or dark set from the
 * system appearance; Android uses `dark` (the app's own appearance).
 */
export type WidgetPalette = {
  background: string;
  surface: string;
  ink: string;
  muted: string;
  accent: string;
  onAccent: string;
  marker: string;
  line: string;
  success: string;
  warning: string;
};
export type WidgetTheme = { light: WidgetPalette; dark: WidgetPalette; isDark: boolean };

export type BalanceActivity = { title: string; amount: string; when: string; credit: boolean };
export type BalanceWidgetData = {
  connected?: boolean;
  amount: string;
  label: string;
  hidden: boolean;
  spent?: string;
  recent?: BalanceActivity[];
  updated?: string;
  theme?: WidgetTheme;
};

export type LectureItem = { time: string; title: string; room: string };
export type LectureWidgetData = {
  day: string;
  time: string;
  title: string;
  detail: string;
  countdown?: string;
  later?: LectureItem[];
  theme?: WidgetTheme;
};

export type TransportRow = { line: string; destination: string; due: string; kind?: "bus" | "train"; late?: boolean };
export type TransportWidgetData = {
  mode: string;
  rows: TransportRow[];
  updated?: string;
  theme?: WidgetTheme;
};

export type FoodRow = {
  venue: string;
  title: string;
  price: string;
  when: string;
};
export type FoodWidgetData = {
  rows: FoodRow[];
  week?: string;
  venues?: string[];
  theme?: WidgetTheme;
};

export type HomeworkItem = { title: string; due: string; course?: string; urgent?: boolean };
export type HomeworkWidgetData = {
  title: string;
  due: string;
  course?: string;
  items?: HomeworkItem[];
  theme?: WidgetTheme;
};

export type WidgetData = {
  balance?: BalanceWidgetData;
  lecture?: LectureWidgetData;
  transport?: TransportWidgetData;
  food?: FoodWidgetData;
  homework?: HomeworkWidgetData;
};

export const WIDGET_DEEP_LINKS = {
  balance: "kopia-local://wallet",
  scan: "kopia-local://scan",
  lecture: "kopia-local://study?mode=today",
  transport: "kopia-local://campus-resource?id=transport",
  food: "kopia-local://campus-resource?id=food",
  homework: "kopia-local://study?view=homework",
} as const;
