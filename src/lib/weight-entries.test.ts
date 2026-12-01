import assert from "node:assert/strict";
import { test } from "node:test";
import {
  computeWeightChangeKg,
  weightTrendDeltaKg,
  groupWeightEntriesByDate,
  latestWeightByDate,
  medianWeightByDate,
  sortWeightEntriesNewestFirst,
} from "./weight-entries.ts";

test("orders by calendar date descending, then measuredAt", () => {
  const entries = [
    {
      id: "old-day",
      date: "2026-08-17",
      measuredAt: "2026-08-18T19:33:00.000Z",
      weightKg: 141.3,
    },
    {
      id: "new-day-late",
      date: "2026-08-18",
      measuredAt: "2026-08-18T16:34:00.000Z",
      weightKg: 137,
    },
    {
      id: "new-day-early",
      date: "2026-08-18",
      measuredAt: "2026-08-18T16:31:00.000Z",
      weightKg: 139,
    },
  ];
  const sorted = sortWeightEntriesNewestFirst(entries);
  assert.deepEqual(sorted.map((e) => e.id), ["new-day-late", "new-day-early", "old-day"]);
});

test("orders by measuredAt within the same calendar day", () => {
  const entries = [
    { id: "a", measuredAt: "2024-08-16T16:32:00.000Z", date: "2024-08-16", weightKg: 138 },
    { id: "b", measuredAt: "2024-08-16T16:34:00.000Z", date: "2024-08-16", weightKg: 139 },
    { id: "c", measuredAt: "2024-08-18T19:13:00.000Z", date: "2024-08-18", weightKg: 140.4 },
  ];
  const sorted = sortWeightEntriesNewestFirst(entries);
  assert.deepEqual(sorted.map((e) => e.id), ["c", "b", "a"]);
});

test("uses id as tie-breaker when date and measuredAt are equal", () => {
  const entries = [
    { id: "a", measuredAt: "2024-08-16T16:32:00.000Z", date: "2024-08-16", weightKg: 138 },
    { id: "b", measuredAt: "2024-08-16T16:32:00.000Z", date: "2024-08-16", weightKg: 139 },
  ];
  const sorted = sortWeightEntriesNewestFirst(entries);
  assert.deepEqual(sorted.map((e) => e.id), ["b", "a"]);
});

test("groups by date with newest calendar day first", () => {
  const entries = [
    {
      id: "old-day",
      date: "2026-08-17",
      measuredAt: "2026-08-18T19:33:00.000Z",
      weightKg: 141.3,
    },
    {
      id: "new-day-late",
      date: "2026-08-18",
      measuredAt: "2026-08-18T16:34:00.000Z",
      weightKg: 137,
    },
    {
      id: "new-day-early",
      date: "2026-08-18",
      measuredAt: "2026-08-18T16:31:00.000Z",
      weightKg: 139,
    },
  ];
  const grouped = groupWeightEntriesByDate(entries);
  assert.deepEqual(grouped.map((g) => g.date), ["2026-08-18", "2026-08-17"]);
  assert.deepEqual(grouped[0].items.map((e) => e.id), ["new-day-late", "new-day-early"]);
});

test("returns change from oldest to newest measurement", () => {
  const oldest = { id: "a", weightKg: 138 };
  const newest = { id: "c", weightKg: 140.4 };
  assert.equal(computeWeightChangeKg(oldest, newest), 2.4);
});

test("тренд веса молчит на 0–2 точках и не берёт чужое число", () => {
  assert.equal(weightTrendDeltaKg([]), null);
  assert.equal(weightTrendDeltaKg([82]), null);
  assert.equal(weightTrendDeltaKg([82, null, 80.5]), null);
  assert.equal(weightTrendDeltaKg([82, 81, 79.2]), -2.8);
  assert.equal(weightTrendDeltaKg([90, 0, 88, 86.7]), -3.3);
});

test("returns null weight change for a single entry", () => {
  const only = { id: "a", weightKg: 80 };
  assert.equal(computeWeightChangeKg(only, only), null);
});

test("keeps the latest measurement per day for stats", () => {
  const entries = [
    { id: "a", measuredAt: "2024-08-16T16:32:00.000Z", date: "2024-08-16", weightKg: 138 },
    { id: "b", measuredAt: "2024-08-16T16:34:00.000Z", date: "2024-08-16", weightKg: 139 },
  ];
  const map = latestWeightByDate(entries);
  assert.equal(map.get("2024-08-16"), 139);
});

test("uses median of all measurements per day for charts", () => {
  const entries = [
    { id: "a", measuredAt: "2024-08-16T08:00:00.000Z", date: "2024-08-16", weightKg: 138 },
    { id: "b", measuredAt: "2024-08-16T12:00:00.000Z", date: "2024-08-16", weightKg: 140 },
    { id: "c", measuredAt: "2024-08-16T20:00:00.000Z", date: "2024-08-16", weightKg: 142 },
    { id: "d", measuredAt: "2024-08-17T08:00:00.000Z", date: "2024-08-17", weightKg: 139 },
    { id: "e", measuredAt: "2024-08-17T20:00:00.000Z", date: "2024-08-17", weightKg: 141 },
  ];
  const map = medianWeightByDate(entries);
  assert.equal(map.get("2024-08-16"), 140);
  assert.equal(map.get("2024-08-17"), 140);
});

test("median rounds even counts to one decimal", () => {
  const entries = [
    { id: "a", measuredAt: "2024-08-16T08:00:00.000Z", date: "2024-08-16", weightKg: 80.1 },
    { id: "b", measuredAt: "2024-08-16T20:00:00.000Z", date: "2024-08-16", weightKg: 80.4 },
  ];
  const map = medianWeightByDate(entries);
  assert.equal(map.get("2024-08-16"), 80.3);
});
