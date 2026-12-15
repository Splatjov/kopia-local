import assert from "node:assert/strict";
import test from "node:test";
import { parseScolarestLinks, venueId, parseMenuPage, parseOpeningHours } from "../dining";

const page = `<html><body>
<a href="https://drive.google.com/file/d/OLD/view">COLLEGE 3 30.11-06.12.2026</a>
<a href="https://drive.google.com/file/d/NOW/view?usp=sharing">NORDMETALL, COLLEGE 3 &amp; GREENHUB 07.12-13.12.2026</a>
<a href="https://drive.google.com/file/d/HOURS/view">⏰ OPENING HOURS</a>
<a href="https://drive.google.com/file/d/SUMMER/view">SUMMER OPENING HOURS</a>
<a href="#privacy">Privacy policy</a>
</body></html>`;

test("lists the current weekly sheets per venue and the opening hours", () => {
  const menu = parseScolarestLinks(page, new Date("2026-12-09T10:00:00Z"));
  assert.equal(menu.sheets.length, 1);
  assert.deepEqual(menu.sheets[0]?.venueIds.sort(), [venueId("College 3"), venueId("Nordmetall & Green Hub")].sort());
  assert.deepEqual(menu.sheets[0]?.week, {
    startDate: "2026-12-07",
    endDate: "2026-12-13",
    label: "07.12–13.12.2026",
  });
  assert.equal(menu.openingHoursUrl, "https://drive.google.com/file/d/HOURS/view");
  assert.equal(menu.stale, false);
  assert.deepEqual(
    menu.venues.map((venue) => venue.name),
    ["College 3", "Nordmetall & Green Hub"],
  );
});

test("falls back to the latest sheets and marks them stale when no week is current", () => {
  const menu = parseScolarestLinks(page, new Date("2026-12-20T10:00:00Z"));
  assert.equal(menu.stale, true);
  assert.equal(menu.sheets[0]?.week.startDate, "2026-12-07");
});

test("handles a week that crosses the new year", () => {
  const menu = parseScolarestLinks(
    '<a href="https://drive.google.com/file/d/X/view">College 3 29.12-04.01.2027</a>',
    new Date("2026-12-30T10:00:00Z"),
  );
  assert.equal(menu.sheets[0]?.week.startDate, "2026-12-29");
  assert.equal(menu.sheets[0]?.week.endDate, "2027-01-04");
});

test("rebuilds rows, dates, prices and venue restrictions from unordered PDF words", () => {
  const menu = parseScolarestLinks(page, new Date("2026-12-09T12:00Z"));
  const [college, nord] = menu.venues;
  const sheet = menu.sheets[0]!;
  const words = [
    { x: 0.15, y: 0.24, text: "SOUP" },
    { x: 0.15, y: 0.33, text: "LUNCH 1 | NOME & COLLEGE 3" },
    { x: 0.15, y: 0.53, text: "GREEN HUB" },
    { x: 0.15, y: 0.75, text: "DINNER 1 | COLLEGE 3" },
    { x: 0.32, y: 0.25, text: "SOUP" },
    { x: 0.32, y: 0.235, text: "TOMATO" },
    { x: 0.38, y: 0.24, text: "1,50 €" },
    { x: 0.325, y: 0.53, text: "TOFU" },
    { x: 0.33, y: 0.75, text: "CHICKEN" },
    { x: 0.35, y: 0.33, text: "RICE" },
    { x: 0.22, y: 0.33, text: "FISH" },
    { x: 0.5, y: 0.88, text: "MONDAYS DÖNER AT COLLEGE 3" },
  ];
  const c3 = parseMenuPage(sheet, words, college!);
  assert.equal(c3[0]?.meals[0]?.name, "Döner");
  assert.equal(c3[1]?.date, "2026-12-08");
  assert.deepEqual(
    c3[1]?.meals.map((item) => item.name),
    ["Tomato soup", "Rice", "Chicken"],
  );
  assert.equal(c3[1]?.meals[0]?.price, "1,50 €");
  assert.deepEqual(
    parseMenuPage(sheet, words, nord!)[1]?.meals.map((item) => item.name),
    ["Tomato soup", "Rice", "Tofu"],
  );
  assert.deepEqual(parseMenuPage(sheet, [], college!), []);
  assert.deepEqual(
    parseOpeningHours(
      [
        { x: 0.35, y: 0.69, text: "Monday - Sunday" },
        { x: 0.35, y: 0.72, text: "Lunch Halal 12 AM - 3 PM" },
      ],
      college!,
    ),
    ["Lunch Halal Mon–Sun 12:00–15:00"],
  );
});
