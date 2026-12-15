import { runningTrips, type Timetable, type Feed } from "./timetable";
import Pbf from "pbf";
import data from "./campus-gtfs.json";
import { upstreamFetch, timeoutSignal } from "./runtime";

export type TransitDeparture = {
  id: string;
  line: "94" | "95" | "RS1";
  kind: "bus" | "train";
  stopName: string;
  destination: string;
  scheduledAt: string;
  realtimeAt?: string;
  delayMinutes: number;
  platform?: string;
  realtime: boolean;
  cancelled: boolean;
};

export type TransitBoard = {
  timetableUpdated?: Partial<Record<"rail" | "bus", number>>;
  stopName: string;
  source: string;
  fetchedAt: string;
  departures: TransitDeparture[];
};

export function displayTransitDestination(line: TransitDeparture["line"], rawDestination: string): string {
  const destination = rawDestination.replace(/Verden\(Aller\)/u, "Verden (Aller)").trim();
  if (line === "94" || line === "95") {
    return destination;
  }
  if (/bremen[ -](?:hbf|hauptbahnhof)/iu.test(destination)) return "Bremen Hbf";
  if (/bremen[ -]farge|vegesack|blumenthal|bremen-burg/iu.test(destination)) return destination;
  return `Bremen Hbf · ${destination}`;
}

function berlinParts(now = new Date()): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return {
    date: `${get("year")}${get("month")}${get("day")}`,
    time: `${get("hour")}${get("minute")}${get("second")}`,
  };
}

function berlinIso(date: string, time: string): string {
  const y = Number(date.slice(0, 4)),
    m = Number(date.slice(4, 6)),
    d = Number(date.slice(6, 8));
  const offsetName =
    new Intl.DateTimeFormat("en", {
      timeZone: "Europe/Berlin",
      timeZoneName: "shortOffset",
    })
      .formatToParts(new Date(Date.UTC(y, m - 1, d, 12)))
      .find((part) => part.type === "timeZoneName")?.value ?? "GMT+1";
  const match = offsetName.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/u);
  const offset = match ? `${match[1]}${match[2]!.padStart(2, "0")}:${match[3] ?? "00"}` : "+01:00";
  return `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}T${time.slice(0, 2)}:${time.slice(2, 4)}:${time.slice(4, 6) || "00"}${offset}`;
}

export function hafasBerlinIso(date: string, rawTime: string): string {
  const value = rawTime.trim();
  const time = value.slice(-6).padStart(6, "0");
  const dayOffset = value.length > 6 ? Number(value.slice(0, -6)) : 0;
  const base = new Date(
    Date.UTC(Number(date.slice(0, 4)), Number(date.slice(4, 6)) - 1, Number(date.slice(6, 8)) + dayOffset),
  );
  const departureDate = `${base.getUTCFullYear()}${String(base.getUTCMonth() + 1).padStart(2, "0")}${String(base.getUTCDate()).padStart(2, "0")}`;
  return berlinIso(departureDate, time);
}

const FEED = "https://gtfsr.vbn.de/gtfsr_connect.bin";
const BUS = "000009014229",
  RAIL = "000009014325";
type Prediction = { delay?: number; time?: number; cancelled: boolean };
type Updates = Map<string, Prediction | null>;
type Trip = { id: string; date: string; start: string; cancelled: boolean; stop?: Stop };
type Stop = { id: string; status: number; departure?: { delay?: number; time?: number } };

function readDescriptor(tag: number, t: Trip, p: Pbf) {
  if (tag === 1) t.id = p.readString();
  if (tag === 2) t.start = p.readString();
  if (tag === 3) t.date = p.readString();
  if (tag === 4) t.cancelled = [3, 7].includes(p.readVarint());
}
function readStop(tag: number, s: Stop, p: Pbf) {
  if (tag === 3)
    s.departure = p.readMessage(
      (key, event, reader) => {
        if (key === 1) event.delay = reader.readVarint(true);
        if (key === 2) event.time = reader.readVarint();
      },
      {} as NonNullable<Stop["departure"]>,
    );
  if (tag === 4) s.id = p.readString();
  if (tag === 5) s.status = p.readVarint();
}
function readTrip(tag: number, t: Trip, p: Pbf) {
  if (tag === 1) p.readMessage(readDescriptor, t);
  if (tag === 2) {
    const stop = p.readMessage(readStop, { id: "", status: 0 });
    if (stop.id === BUS || stop.id === RAIL) t.stop = stop;
  }
}
// VBN bus IDs match the static feed. DELFI uses a separate ID space, so
// rail predictions require a unique origin time on both sides at this stop.
export function readVbn(bytes: Uint8Array, now: number): Updates {
  let timestamp = 0;
  const updates: Updates = new Map();
  new Pbf(bytes).readFields((tag, _, p) => {
    if (tag === 1)
      p.readMessage((k, _, reader) => {
        if (k === 3) timestamp = reader.readVarint() * 1000;
      }, null);
    if (tag !== 2) return;
    p.readMessage((key, _, entity) => {
      if (key !== 3) return;
      const t = entity.readMessage<Trip>(readTrip, { id: "", date: "", start: "", cancelled: false });
      if (!t.date || (!t.stop && !t.cancelled)) return;
      const id = t.date + "/" + (t.stop?.id === RAIL ? "rail/" + t.start : t.id);
      const prediction = { ...t.stop?.departure, cancelled: t.cancelled || t.stop?.status === 1 };
      updates.set(id, updates.has(id) || t.stop?.status === 2 ? null : prediction);
    }, null);
  }, null);
  if (!timestamp || Math.abs(timestamp - now) > 300000) return new Map();
  return updates;
}

const downloaded: Partial<Record<Feed, Timetable>> = {};
const installed: Partial<Record<Feed, number>> = {};
export function installTimetable(feed: Feed, table: Timetable, updated = Date.now()) {
  downloaded[feed] = table;
  installed[feed] = updated;
}
export function serviceDate(now = new Date()) {
  return berlinParts(now).date;
}

type Mode = "all" | "buses" | "rs1";
export function campusDepartures(mode: Mode, now: number, updates: Updates): TransitBoard {
  const departures: TransitDeparture[] = [];
  const { date } = berlinParts(new Date(now));
  const today = Date.UTC(+date.slice(0, 4), +date.slice(4, 6) - 1, +date.slice(6));
  for (const delta of [-1, 0, 1]) {
    const day = new Date(today + delta * 86400000);
    const key = day.toISOString().slice(0, 10).replace(/-/g, "");
    // GTFS service time is measured from local noon minus twelve hours.
    const midnight = Date.parse(berlinIso(key, "120000")) - 43200000;
    for (const rail of [false, true]) {
      if (mode === (rail ? "buses" : "rs1")) continue;
      const latest = downloaded[rail ? "rail" : "bus"];
      const bundle = (rail ? data.DELFI : data.VBN) as unknown as Timetable;
      const refreshed = latest ? runningTrips(latest, day) : [];
      const rows = refreshed.length ? refreshed : runningTrips(bundle, day);
      const starts = new Map<string, number>();
      if (rail) for (const row of rows) starts.set(row[6], (starts.get(row[6]) ?? 0) + 1);
      for (const [, seconds, line, destination, id, platform, start] of rows) {
        const scheduled = midnight + seconds * 1000;
        const prediction =
          rail && starts.get(start) !== 1 ? undefined : updates.get(key + "/" + (rail ? "rail/" + start : id));
        const live =
          prediction?.time !== undefined
            ? prediction.time * 1000
            : prediction?.delay !== undefined
              ? scheduled + prediction.delay * 1000
              : undefined;
        const time = live ?? scheduled;
        if (time < now - 60000 || time > now + 18 * 3600000) continue;
        departures.push({
          id: key + "/" + line + "/" + id,
          line,
          kind: rail ? "train" : "bus",
          stopName: rail ? "Schönebeck" : "Taunusstraße",
          destination: displayTransitDestination(line, destination),
          scheduledAt: new Date(scheduled).toISOString(),
          realtimeAt: live === undefined ? undefined : new Date(live).toISOString(),
          delayMinutes: Math.round((time - scheduled) / 60000),
          platform: platform || undefined,
          realtime: live !== undefined,
          cancelled: prediction?.cancelled ?? false,
        });
      }
    }
  }
  departures.sort((a, b) => (a.realtimeAt ?? a.scheduledAt).localeCompare(b.realtimeAt ?? b.scheduledAt));
  return {
    stopName: mode === "all" ? "Taunusstraße + Schönebeck" : mode === "buses" ? "Taunusstraße" : "Schönebeck",
    source: "VBN · DELFI",
    timetableUpdated: { ...installed },
    fetchedAt: new Date(now).toISOString(),
    departures,
  };
}

let pending: Promise<Updates> | undefined;
let refreshAt = 0;
async function loadUpdates() {
  const response = await upstreamFetch(undefined, FEED, { signal: timeoutSignal(12000) });
  if (!response.ok) throw new Error("VBN feed unavailable");
  return readVbn(new Uint8Array(await response.arrayBuffer()), Date.now());
}
export async function transitBoard(mode: Mode = "all"): Promise<TransitBoard> {
  if (!pending || Date.now() >= refreshAt) {
    refreshAt = Date.now() + 90000;
    pending = loadUpdates().catch(() => new Map());
  }
  const updates = await pending;
  return campusDepartures(mode, Date.now(), updates);
}
