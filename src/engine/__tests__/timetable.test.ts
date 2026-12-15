import test from "node:test";
import assert from "node:assert/strict";
import { extractTimetable, runningTrips, type Timetable } from "../timetable";
import { DAY, nextSnapshot } from "../timetable-sync";

const today = "20261214",
  now = Date.parse("2026-12-14T08:00:00Z");
const getTable = async () =>
  extractTimetable(
    "rail",
    async (table, key) => {
      const files: Record<string, string[]> = {
        stops:
          key === "stop_name"
            ? ["stop_name,stop_id,location_type", "Bremen-Schönebeck,1,0"]
            : ["stop_name,stop_id", "Bremen-Farge,2", '"Verden, Bahnhof",3'],
        routes: ["route_short_name,route_id", "RS1,r"],
        calendar: [
          "service_id,start_date,end_date,monday,tuesday,wednesday,thursday,friday,saturday,sunday",
          "s,20260101,20271231,1,1,1,1,1,1,1",
        ],
        calendar_dates: ["service_id,date,exception_type", "s,20261225,2"],
        trips: ["trip_id,service_id,route_id", ...Array.from({ length: 10 }, (_, i) => i + ",s,r")],
        stop_times: [
          "trip_id,stop_id,departure_time,stop_sequence,pickup_type",
          ...Array.from({ length: 10 }, (_, i) => [
            [i, 2 + (i % 2), "25:00:00", 3, 1].join(","),
            [i, 1, "24:10:00", 2, i === 9 ? 1 : 0].join(","),
            [i, 4, "23:50:00", 1, 0].join(","),
          ]).flat(),
        ],
      };
      return files[table]!;
    },
    today,
  );
test("extracts RS1 from unsorted times, uses the last station, and applies date exceptions", async () => {
  const table = await getTable();
  assert.equal(table.trips.length, 9);
  assert.deepEqual(table.trips[1], ["s", 87000, "RS1", "Verden, Bahnhof", "1", "", "23:50:00"]);
  assert.equal(runningTrips(table, new Date("2026-12-25")).length, 0);
});
test("daily use does not re-download archives, changed versions refresh automatically", async () => {
  const table = await getTable();
  const previous = { table, version: "one", checked: now, downloaded: now };
  const fail = async (): Promise<never> => {
    throw new Error("unexpected download");
  };
  assert.equal(await nextSnapshot(previous, "rail", now + DAY, today, fail, fail), undefined);
  const same = await nextSnapshot(previous, "rail", now + 7 * DAY, today, async () => "one", fail);
  assert.equal(same?.downloaded, now);
  assert.equal(same?.checked, now + 7 * DAY);
  const updated = await nextSnapshot(previous, "rail", now + 7 * DAY, today, async () => "two", getTable);
  assert.equal(updated?.version, "two");
  assert.equal(updated?.downloaded, now + 7 * DAY);
});
test("network failure, an empty timetable or missing routes cannot replace the last usable feed", async () => {
  const previous = { table: await getTable(), version: "one", checked: now, downloaded: now };
  const empty: Timetable = { trips: [], calendars: {} };
  await assert.rejects(
    nextSnapshot(
      previous,
      "rail",
      now + 8 * DAY,
      today,
      async () => "two",
      async () => empty,
    ),
  );
  await assert.rejects(nextSnapshot(previous, "bus", now + 8 * DAY, today, async () => "two", getTable));
  await assert.rejects(
    nextSnapshot(
      previous,
      "rail",
      now + 8 * DAY,
      today,
      async () => {
        throw new Error("offline");
      },
      getTable,
    ),
  );
  assert.equal(previous.version, "one");
  assert.equal(previous.table.trips.length, 9);
});

test("the departure board uses the downloaded timetable after midnight, including matched predictions", async () => {
  const { campusDepartures, installTimetable } = await import("../transit.js");
  const table = await getTable();
  installTimetable("rail", table, now);
  const board = campusDepartures(
    "rs1",
    Date.parse("2026-12-14T23:05:00Z"),
    new Map([["20261214/rail/23:50:00", { delay: 360, cancelled: false }]]),
  );
  assert.equal(board.timetableUpdated?.rail, now);
  assert.equal(board.departures[0]?.scheduledAt, "2026-12-14T23:10:00.000Z");
  // Multiple trains with the same origin time must not receive the same prediction.
  assert.equal(board.departures[0]?.realtime, false);
  const unique = { ...table, trips: table.trips.slice(0, 1) };
  installTimetable("rail", unique, now);
  const updated = campusDepartures(
    "rs1",
    Date.parse("2026-12-14T23:05:00Z"),
    new Map([["20261214/rail/23:50:00", { delay: 360, cancelled: false }]]),
  );
  assert.equal(updated.departures[0]?.realtimeAt, "2026-12-14T23:16:00.000Z");
});
