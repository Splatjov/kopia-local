import { loadDocument } from "./dom";
import { sha256Hex, timeoutSignal, upstreamFetch } from "./runtime";

export type DiningMeal = { category: string; name: string; price?: string };
export type DiningDay = { date: string; label: string; meals: DiningMeal[] };
export type DiningVenue = {
  id: string;
  name: string;
  openingHours: string[];
  days: DiningDay[];
};
export type DiningWeek = { startDate: string; endDate: string; label: string };
/** A weekly menu sheet as Scolarest publishes it. The original remains available alongside parsed meals. */
export type DiningMenuSheet = {
  id: string;
  title: string;
  url: string;
  venueIds: string[];
  week: DiningWeek;
};
export type DiningMenu = {
  week: string;
  weeks: DiningWeek[];
  source: string;
  fetchedAt: string;
  parser: string;
  stale: boolean;
  venues: DiningVenue[];
  sheets: DiningMenuSheet[];
  openingHoursUrl?: string;
};

const SOURCE = "https://wonderl.ink/@scolarest";
const COLLEGE_3 = "College 3";
const NORDMETALL = "Nordmetall & Green Hub";
const COLLEGE_3_LABEL = /college\s*3/iu;
const NORDMETALL_LABEL = /nordmetall|\bnome\b|green\s*hub/iu;
const WEEK_RANGE = /(\d{2})\.(\d{2})\.?\s*[/–—-]\s*(\d{2})\.(\d{2})\.(\d{4})/u;
const MEMORY_TTL_MS = 30 * 60_000;
let memoryCache: { expiresAt: number; menu: DiningMenu } | null = null;

export function venueId(name: string): string {
  return sha256Hex(name).slice(0, 12);
}

function captionWeek(caption: string): DiningWeek | null {
  const match = caption.match(WEEK_RANGE);
  if (!match) return null;
  const startYear = Number(match[5]) - (Number(match[2]) > Number(match[4]) ? 1 : 0);
  return {
    startDate: `${startYear}-${match[2]}-${match[1]}`,
    endDate: `${match[5]}-${match[4]}-${match[3]}`,
    label: `${match[1]}.${match[2]}–${match[3]}.${match[4]}.${match[5]}`,
  };
}

function berlinToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function absoluteLink(href: string): string | null {
  try {
    const url = new URL(href, SOURCE);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Read the weekly menu sheets and the opening-hours sheet from the Scolarest link page. */
export function parseScolarestLinks(html: string, now = new Date()): DiningMenu {
  const $ = loadDocument(html);
  const links = $("a")
    .toArray()
    .map((node) => ({
      label: $(node).text().replace(/\s+/gu, " ").trim(),
      href: $(node).attr("href") ?? "",
    }));
  const college = venueId(COLLEGE_3),
    nordmetall = venueId(NORDMETALL);
  const sheets = links.flatMap((link): DiningMenuSheet[] => {
    const week = captionWeek(link.label);
    const url = absoluteLink(link.href);
    if (!week || !url) return [];
    const venueIds = [
      ...(COLLEGE_3_LABEL.test(link.label) ? [college] : []),
      ...(NORDMETALL_LABEL.test(link.label) ? [nordmetall] : []),
    ];
    if (!venueIds.length) return [];
    return [
      {
        id: sha256Hex(url).slice(0, 16),
        title: link.label,
        url,
        venueIds,
        week,
      },
    ];
  });
  const today = berlinToday(now);
  const current = sheets
    .filter((sheet) => sheet.week.endDate >= today)
    .sort((a, b) => a.week.startDate.localeCompare(b.week.startDate));
  const selected = current.length
    ? current
    : [...sheets].sort((a, b) => b.week.startDate.localeCompare(a.week.startDate)).slice(0, 2);
  const weeks = [...new Map(selected.map((sheet) => [sheet.week.startDate, sheet.week])).values()];
  const opening = links.find((link) => /OPENING HOURS/iu.test(link.label) && !/SUMMER/iu.test(link.label));
  if (!selected.length && !opening) throw new Error("No Scolarest menus are published right now.");
  return {
    week: weeks.map((week) => week.label).join(" · "),
    weeks,
    source: SOURCE,
    fetchedAt: now.toISOString(),
    parser: "Scolarest weekly sheets",
    stale: !weeks.some((week) => week.startDate <= today && week.endDate >= today),
    venues: [COLLEGE_3, NORDMETALL].map((name) => ({
      id: venueId(name),
      name,
      openingHours: [],
      days: [],
    })),
    sheets: selected,
    openingHoursUrl: opening ? (absoluteLink(opening.href) ?? undefined) : undefined,
  };
}

export type PdfWord = { text: string; x: number; y: number };
type PdfReader = (bytes: Uint8Array) => Promise<PdfWord[][]>;
let readPdf: PdfReader | undefined;
export function installMenuReader(reader: PdfReader) {
  readPdf = reader;
}

function lines(words: PdfWord[]) {
  const groups: PdfWord[][] = [];
  for (const word of words.filter((w) => w.text !== "\ufffc").sort((a, b) => a.y - b.y)) {
    const last = groups.at(-1);
    if (last && word.y - last[0]!.y < 0.009) last.push(word);
    else groups.push([word]);
  }
  return groups.map((row) =>
    row
      .sort((a, b) => a.x - b.x)
      .map((w) => w.text)
      .join(" ")
      .trim(),
  );
}

// The sheet's text layer is in drawing order, including hidden weekday
// labels. Reconstruct the printed table from normalized word centres.
const columns = [0.197, 0.297, 0.398, 0.498, 0.601, 0.701, 0.806, 0.915];
const borders = [0.226, 0.282, 0.394, 0.485, 0.578, 0.698, 0.805, 0.867];
const categories = ["SOUP", "LUNCH 1", "LUNCH 2", "GREEN HUB", "VEGGIE LUNCH", "DINNER 1", "DINNER 2"];

function dish(category: string, words: PdfWord[]): DiningMeal | null {
  const raw = lines(words).join(" ");
  const price = raw.match(/\b(\d{1,2}[.,]\d{2})\s*€?/u);
  const name = raw
    .replace(price?.[0] ?? "", "")
    .replace(/€/gu, "")
    .replace(/\s*\|\s*/gu, " · ")
    .replace(/-\s+/gu, "-")
    .replace(/^[\s·/]+|[\s·/]+$/gu, "")
    .replace(/\s+/gu, " ")
    .trim()
    .toLowerCase()
    .replace(/(^|· )\p{L}/gu, (c) => c.toUpperCase())
    .replace(/\bbbq\b/gu, "BBQ");
  if (!/\p{L}/u.test(name)) return null;
  return { category, name, ...(price ? { price: price[1]!.replace(".", ",") + " €" } : {}) };
}
export function parseMenuPage(sheet: DiningMenuSheet, words: PdfWord[], venue: DiningVenue): DiningDay[] {
  if (!sheet.venueIds.includes(venue.id)) return [];
  const labels = categories.map((category, i) => {
    const text = lines(words.filter((w) => w.x < columns[0]! && w.y >= borders[i]! && w.y < borders[i + 1]!))
      .join(" ")
      .toUpperCase();
    return { category, text };
  });
  if (labels.filter(({ category, text }) => text.includes(category.split(" ")[0]!)).length < 3) return [];
  const college = venue.name === COLLEGE_3;
  const note = lines(words.filter((w) => w.y >= 0.867)).join(" ");
  const doner = college && /MONDAY.*D[ÖO]NER.*COLLEGE\s*3/iu.test(note);
  const days: DiningDay[] = [];
  for (let col = 0; col < 7; col++) {
    const date = new Date(Date.parse(sheet.week.startDate) + col * 86400000);
    const iso = date.toISOString().slice(0, 10);
    if (iso > sheet.week.endDate) break;
    const label = date.toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
    const column = words.filter((w) => w.x >= columns[col]! && w.x < columns[col + 1]!);
    const meals: DiningMeal[] = [];
    if (doner && date.getUTCDay() === 1) meals.push({ name: "Döner", category: "LUNCH" });
    else
      labels.forEach(({ category, text }, i) => {
        if (!text) return;
        const c3 = COLLEGE_3_LABEL.test(text),
          nm = NORDMETALL_LABEL.test(text) || category === "GREEN HUB";
        if ((c3 || nm) && (college ? !c3 : !nm)) return;
        const meal = dish(
          category,
          column.filter((w) => w.y >= borders[i]! && w.y < borders[i + 1]!),
        );
        if (meal) meals.push(meal);
      });
    if (meals.length) days.push({ date: iso, label, meals });
  }
  return days;
}

function timeRange(line: string) {
  const m = line.match(/(\d{1,2})(:\d{2})?\s*(AM|PM)?\s*[-–—]\s*(\d{1,2})(:\d{2})?\s*(AM|PM)/iu);
  if (!m) return "";
  // Scolarest prints the start of lunch as 12 AM.
  const clock = (h: string, minutes?: string, period?: string) =>
    String(+h + (+h < 12 && period?.toUpperCase() === "PM" ? 12 : 0)).padStart(2, "0") + (minutes ?? ":00");
  return clock(m[1]!, m[2], m[3] ?? m[6]) + "–" + clock(m[4]!, m[5], m[6]);
}
export function parseOpeningHours(words: PdfWord[], venue: DiningVenue) {
  const college = venue.name === COLLEGE_3;
  const rows = lines(words.filter((w) => w.y > 0.6 && w.y < 0.9 && (college ? w.x > 0.29 && w.x < 0.51 : w.x < 0.29)));
  const result: string[] = [];
  let days = "";
  for (const row of rows) {
    if (/Monday/i.test(row)) days = /Friday/i.test(row) ? "Mon–Fri" : "Mon–Sun";
    const service = row.match(/^(Breakfast|Lunch(?: Halal)?|Dinner(?: Halal)?|Food Court|Servicebreak)/iu);
    const range = timeRange(row);
    if (service && range) result.push([service[0], days, range].join(" "));
  }
  const footer = lines(words.filter((w) => w.y > 0.9)).join(" ");
  if (!college && /brunch.*nordmetall.*saturday.*sunday/iu.test(footer) && timeRange(footer))
    result.push("Brunch Sat–Sun " + timeRange(footer));
  return result;
}

async function pages(link: string) {
  if (!readPdf) return [];
  const url = new URL(link);
  const id = url.pathname.match(/\/d\/([\w-]+)/u)?.[1] ?? url.searchParams.get("id");
  if (url.hostname !== "drive.google.com" || !id) return [];
  const response = await upstreamFetch(
    undefined,
    "https://drive.usercontent.google.com/download?id=" + encodeURIComponent(id) + "&export=download&confirm=t",
    { signal: timeoutSignal(18000) },
  );
  if (!response.ok || Number(response.headers.get("content-length")) > 12000000) return [];
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length > 12000000 || String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-") return [];
  return readPdf(bytes);
}

export function diningMenu(force?: boolean): Promise<DiningMenu> {
  if (!force && memoryCache && memoryCache.expiresAt > Date.now()) return Promise.resolve(memoryCache.menu);
  return loadMenu();
}
async function loadMenu() {
  const page = await upstreamFetch(undefined, SOURCE, {
    headers: { accept: "text/html", "user-agent": "KOPIA Local/1.0" },
    signal: timeoutSignal(15000),
  });
  if (!page.ok) throw new Error("Could not load Scolarest menus.");
  const menu = parseScolarestLinks(await page.text());
  for (const sheet of menu.sheets.slice(0, 4)) {
    const content = await pages(sheet.url).catch(() => []);
    for (const venue of menu.venues) {
      for (const words of content) {
        for (const day of parseMenuPage(sheet, words, venue)) {
          if (!venue.days.some((d) => d.date === day.date)) venue.days.push(day);
        }
      }
      venue.days.sort((a, b) => a.date.localeCompare(b.date));
    }
  }
  if (menu.openingHoursUrl) {
    const hours = await pages(menu.openingHoursUrl).catch(() => []);
    for (const venue of menu.venues) venue.openingHours = hours.flatMap((words) => parseOpeningHours(words, venue));
  }
  const parsed = menu.venues.some((v) => v.days.length);
  if (parsed) menu.parser = "Scolarest PDF";
  memoryCache = { expiresAt: Date.now() + (parsed ? MEMORY_TTL_MS : 60000), menu };
  return menu;
}
