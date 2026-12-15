import type { TransitDeparture } from "./transit";

export type Feed = "bus" | "rail";
export type Timetable = {
  calendars: Record<string, [string, string, string, Record<string, boolean>]>;
  trips: [string, number, TransitDeparture["line"], string, string, string, string][];
};
export type SelectRows = (table: string, key: string, values: string[]) => Promise<string[]>;
type Row = Record<string, string>;

function cells(line: string) {
  const fields: string[] = [];
  let field = "",
    quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (c === '"') {
      if (quoted && line[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === "," && !quoted) {
      fields.push(field);
      field = "";
    } else field += c;
  }
  if (quoted) throw new Error("Unclosed GTFS field");
  fields.push(field);
  return fields;
}

export function runningTrips(table: Timetable, day: Date) {
  const key = day.toISOString().slice(0, 10).replace(/-/g, "");
  const active = new Set(
    Object.entries(table.calendars)
      .filter(
        ([, [start, end, week, changes]]) =>
          changes[key] ?? (start <= key && end >= key && week[day.getUTCDay()] === "1"),
      )
      .map(([id]) => id),
  );
  return table.trips.filter(([service]) => active.has(service));
}

function clock(value: string | undefined) {
  if (!value || !/^\d{1,2}:[0-5]\d:[0-5]\d$/.test(value)) throw new Error("Invalid GTFS departure");
  const [h, m, s] = value.split(":").map(Number);
  return h! * 3600 + m! * 60 + s!;
}

export function checkCoverage(table: Timetable, feed: Feed, firstDay: string) {
  const start = Date.UTC(+firstDay.slice(0, 4), +firstDay.slice(4, 6) - 1, +firstDay.slice(6));
  if (!Number.isFinite(start)) throw new Error("Invalid service date");
  const lines = new Set(table.trips.map((t) => t[2]));
  if (feed === "rail" ? !lines.has("RS1") : !lines.has("94") || !lines.has("95"))
    throw new Error("Missing campus route");
  // A truncated feed or a changed stop must never overwrite a usable cache.
  for (let i = 0; i < 7; i++) {
    const rows = runningTrips(table, new Date(start + i * 86400000));
    if (rows.length < 8 || new Set(rows.map((t) => t[3])).size < 2) throw new Error("Incomplete campus timetable");
  }
}

export async function extractTimetable(feed: Feed, select: SelectRows, firstDay: string) {
  async function rows(table: string, key: string, values: string[]) {
    if (!values.length) throw new Error("Missing GTFS " + key);
    const [header, ...data] = await select(table, key, values);
    if (!header) throw new Error("Missing GTFS " + table);
    const names = cells(header);
    return data.map((line) => {
      const fields = cells(line);
      if (fields.length !== names.length) throw new Error("Invalid GTFS " + table);
      return Object.fromEntries(names.map((name, i) => [name, fields[i]!])) as Row;
    });
  }
  const rail = feed === "rail";
  const stops = new Map(
    (await rows("stops", "stop_name", [rail ? "Bremen-Schönebeck" : "Bremen Taunusstraße"]))
      .filter((r) => !r.location_type || r.location_type === "0")
      .map((r) => [r.stop_id!, r.platform_code ?? ""]),
  );
  const routes = new Map(
    (await rows("routes", "route_short_name", rail ? ["RS1", "RS 1"] : ["94", "95"])).map((r) => [
      r.route_id!,
      r.route_short_name!.replace(" ", "") as TransitDeparture["line"],
    ]),
  );
  const trips = new Map((await rows("trips", "route_id", [...routes.keys()])).map((r) => [r.trip_id!, r]));
  const times = rail
    ? await rows("stop_times", "trip_id", [...trips.keys()])
    : await rows("stop_times", "stop_id", [...stops.keys()]);
  const campus = times.filter((row) => stops.has(row.stop_id!) && trips.has(row.trip_id!) && row.pickup_type !== "1");
  // The regional rail feed omits trip_headsign. Use the actual final stop,
  // and the departure from the first stop to match the VBN prediction.
  const first = new Map<string, Row>(),
    last = new Map<string, Row>();
  let names = new Map<string, string>();
  if (rail) {
    for (const row of times) {
      const id = row.trip_id!;
      if (!first.has(id) || +row.stop_sequence! < +first.get(id)!.stop_sequence!) first.set(id, row);
      if (!last.has(id) || +row.stop_sequence! > +last.get(id)!.stop_sequence!) last.set(id, row);
    }
    const terminalIds = [...new Set(campus.map((r) => last.get(r.trip_id!)!.stop_id!))];
    names = new Map((await rows("stops", "stop_id", terminalIds)).map((r) => [r.stop_id!, r.stop_name!]));
  }
  const table: Timetable = { calendars: {}, trips: [] };
  const services = new Set<string>();
  for (const row of campus) {
    const id = row.trip_id!,
      trip = trips.get(id)!;
    const destination = trip.trip_headsign || names.get(last.get(id)?.stop_id ?? "");
    if (!destination || !trip.service_id) throw new Error("Incomplete GTFS trip");
    services.add(trip.service_id);
    table.trips.push([
      trip.service_id,
      clock(row.departure_time),
      routes.get(trip.route_id!)!,
      destination,
      id,
      stops.get(row.stop_id!)!,
      first.get(id)?.departure_time ?? "",
    ]);
  }
  for (const id of services) table.calendars[id] = ["", "", "0000000", {}];
  for (const row of await rows("calendar", "service_id", [...services])) {
    const days = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
      .map((d) => row[d])
      .join("");
    table.calendars[row.service_id!] = [row.start_date!, row.end_date!, days, {}];
  }
  for (const row of await rows("calendar_dates", "service_id", [...services])) {
    table.calendars[row.service_id!]![3][row.date!] = row.exception_type === "1";
  }
  checkCoverage(table, feed, firstDay);
  return table;
}
