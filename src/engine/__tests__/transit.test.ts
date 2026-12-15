import assert from "node:assert/strict";
import test from "node:test";
import Pbf from "pbf";
import { readVbn, displayTransitDestination, hafasBerlinIso } from "../transit";

test("normalizes bus directions around Taunusstraße", () => {
  assert.equal(displayTransitDestination("94", "Schwanewede-Nord"), "Schwanewede-Nord");
  assert.equal(displayTransitDestination("95", "Bockhorn"), "Bockhorn");
  assert.equal(displayTransitDestination("94", "Marßel"), "Marßel");
  assert.equal(displayTransitDestination("95", "Gröpelingen"), "Gröpelingen");
});

test("makes Bremen Hbf explicit on inbound RS1 services", () => {
  assert.equal(displayTransitDestination("RS1", "Bremen Hbf"), "Bremen Hbf");
  assert.equal(displayTransitDestination("RS1", "Verden(Aller)"), "Bremen Hbf · Verden (Aller)");
  assert.equal(displayTransitDestination("RS1", "Bremen-Farge"), "Bremen-Farge");
});

test("reads HAFAS service-day offsets after midnight", () => {
  assert.equal(hafasBerlinIso("20260915", "225200"), "2026-09-15T22:52:00+02:00");
  assert.equal(hafasBerlinIso("20260915", "01002400"), "2026-09-16T00:24:00+02:00");
});

test("official GTFS-RT updates expire and distinguish zero delay, early departures and skips", () => {
  const now = Date.parse("2026-12-14T18:46:19Z");
  const feed = new Pbf();
  feed.writeMessage(1, (_, header) => header.writeVarintField(3, now / 1000), null);
  for (const [id, delay, skip] of [
    ["123", 0, false],
    ["124", -60, false],
    ["125", 0, true],
  ] as const) {
    feed.writeMessage(
      2,
      (_, entity) =>
        entity.writeMessage(
          3,
          (_, trip) => {
            trip.writeMessage(
              1,
              (_, descriptor) => {
                descriptor.writeStringField(1, id);
                descriptor.writeStringField(3, "20261214");
              },
              null,
            );
            trip.writeMessage(
              2,
              (_, stop) => {
                stop.writeStringField(4, "000009014229");
                stop.writeVarintField(5, skip ? 1 : 0);
                stop.writeMessage(3, (_, event) => event.writeVarintField(1, delay), null);
              },
              null,
            );
          },
          null,
        ),
      null,
    );
  }
  const bytes = feed.finish();
  const updates = readVbn(bytes, now);
  assert.equal(updates.get("20261214/123")?.delay, 0);
  assert.equal(updates.get("20261214/124")?.delay, -60);
  assert.equal(updates.get("20261214/125")?.cancelled, true);
  assert.equal(readVbn(bytes, now + 360000).size, 0);
});
