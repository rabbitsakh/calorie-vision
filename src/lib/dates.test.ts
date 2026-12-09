import assert from "node:assert/strict";
import { test } from "node:test";
import {
  dateRangeEnding,
  formatDateShort,
  formatDateWords,
  formatTimeShort,
  formatUserDayLabel,
  formatYearMonth,
  getMonthGrid,
  isDateKey,
  mondayOfWeek,
  monthDateRange,
  parseYearMonth,
  shiftDateKey,
  shiftYearMonth,
  toDateKeyTz,
} from "./dates.ts";

test("builds a Monday-first grid for August 2026", () => {
  const grid = getMonthGrid(2026, 7);
  assert.equal(grid.length % 7, 0);
  assert.equal(grid[0], null);
  assert.equal(grid[4], null);
  assert.equal(grid[5], "2026-08-01");
  assert.equal(grid[35], "2026-08-31");
});

test("parses and shifts year-month values", () => {
  assert.deepEqual(parseYearMonth("2026-08"), { year: 2026, monthIndex: 7 });
  assert.equal(formatYearMonth(2026, 7), "2026-08");
  assert.deepEqual(shiftYearMonth(2026, 0, -1), { year: 2025, monthIndex: 11 });
  assert.deepEqual(monthDateRange(2026, 7), { start: "2026-08-01", end: "2026-08-31" });
});

test("validates YYYY-MM-DD date keys", () => {
  assert.equal(isDateKey("2026-09-01"), true);
  assert.equal(isDateKey("2026-02-31"), false);
  assert.equal(isDateKey("01.09.2026"), false);
});

test("formats stored date keys as Russian words", () => {
  const now = new Date(2026, 11, 8);
  assert.equal(formatDateWords("2026-09-01", now), "1 сентября");
  assert.equal(formatDateWords("2025-09-01", now), "1 сентября 2025 г.");
});

test("короткая дата без года и с сегодня/вчера", () => {
  assert.equal(formatDateShort("2026-11-30"), "30 нояб.");
  assert.equal(formatDateShort("2026-12-07"), "7 дек.");
  assert.equal(formatUserDayLabel("2026-12-07", "2026-12-07"), "Сегодня, 7 дек.");
  assert.equal(formatUserDayLabel("2026-12-06", "2026-12-07"), "Вчера, 6 дек.");
  assert.equal(formatUserDayLabel("2026-11-30", "2026-12-07"), "30 нояб.");
  assert.equal(formatUserDayLabel("не-дата", "2026-12-07"), "не-дата");
});

test("shifts date keys and builds inclusive ranges", () => {
  assert.equal(shiftDateKey("2026-09-01", -1), "2026-08-31");
  assert.equal(shiftDateKey("2026-09-01", 1), "2026-09-02");
  assert.deepEqual(dateRangeEnding("2026-09-03", 3), ["2026-09-01", "2026-09-02", "2026-09-03"]);
});

test("mondayOfWeek starts ISO weeks on Monday", () => {
  assert.equal(mondayOfWeek("2026-08-22"), "2026-08-17");
  assert.equal(mondayOfWeek("2026-08-17"), "2026-08-17");
  // Sunday belongs to the week that started the previous Monday
  assert.equal(mondayOfWeek("2026-08-23"), "2026-08-17");
  const mon = mondayOfWeek("2026-09-11");
  assert.equal(mon, "2026-09-07");
  assert.equal(shiftDateKey(mon, 6), "2026-09-13");
});

test("toDateKeyTz returns YYYY-MM-DD in the given timezone", () => {
  // UTC midnight Aug 18 is already Aug 18 in Moscow (UTC+3) but same in UTC.
  const utcMidnight = new Date("2026-08-18T00:00:00Z");
  assert.equal(toDateKeyTz(utcMidnight, "UTC"), "2026-08-18");
  assert.equal(toDateKeyTz(utcMidnight, "Europe/Moscow"), "2026-08-18");

  // UTC 23:00 Aug 17 is still Aug 17 in UTC but already Aug 18 in Moscow.
  const utcLate = new Date("2026-08-17T23:00:00Z");
  assert.equal(toDateKeyTz(utcLate, "UTC"), "2026-08-17");
  assert.equal(toDateKeyTz(utcLate, "Europe/Moscow"), "2026-08-18");
});

test("formatTimeShort formats a UTC time correctly in a specific timezone", () => {
  const ts = new Date("2026-08-18T10:30:00Z");
  const moscow = formatTimeShort(ts, "Europe/Moscow");
  assert.equal(moscow, "13:30");
});

test("formatTimeShort shows Sakhalin breakfast, not the UTC clock", () => {
  const logged = new Date("2026-11-03T23:28:00.000Z");
  assert.equal(formatTimeShort(logged, "Asia/Sakhalin"), "10:28");
  assert.equal(formatTimeShort(logged, "UTC"), "23:28");
});
