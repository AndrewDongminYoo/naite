import assert from "node:assert/strict";
import { test } from "node:test";
import { dayFromIndex, dayOfYear, daysInYear, parseWallClock, weekOfDay, weekdayIndex } from "../src/dates.ts";

test("day of year is zero-based and survives a leap day", () => {
  assert.equal(dayOfYear(2026, 1, 1), 0);
  assert.equal(dayOfYear(2026, 12, 25), 358);
  assert.equal(dayOfYear(2024, 3, 1), 60);
  assert.equal(daysInYear(2024), 366);
  assert.equal(daysInYear(2026), 365);
});

test("an index maps back to its calendar day", () => {
  assert.deepEqual(dayFromIndex(2026, 358), { year: 2026, month: 12, day: 25, iso: "2026-12-25" });
  assert.equal(dayFromIndex(2026, 0).iso, "2026-01-01");
});

test("weekday index starts on Monday", () => {
  // January 1, 2026 is a Thursday.
  assert.equal(weekdayIndex(2026, 1, 1), 3);
  // December 25, 2026 is a Friday.
  assert.equal(weekdayIndex(2026, 12, 25), 4);
});

test("weeks are counted from January 1", () => {
  assert.equal(weekOfDay(0), 0);
  assert.equal(weekOfDay(6), 0);
  assert.equal(weekOfDay(7), 1);
  assert.equal(weekOfDay(358), 51);
});

test("the wall clock keeps the zone the author recorded", () => {
  assert.deepEqual(parseWallClock("2026-03-02T23:30:00-08:00"), {
    year: 2026,
    month: 3,
    day: 2,
    hour: 23,
    minute: 30,
    second: 0,
  });
  assert.deepEqual(parseWallClock("2026-12-25T00:04:59+09:00"), {
    year: 2026,
    month: 12,
    day: 25,
    hour: 0,
    minute: 4,
    second: 59,
  });
  assert.equal(parseWallClock("not a date"), null);
});
