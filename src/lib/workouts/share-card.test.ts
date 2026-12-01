import assert from "node:assert/strict";
import { test } from "node:test";
import { buildWorkoutShareCard } from "./share-card.ts";

test("карточка собирает дату, время, тоннаж, подходы и рекорды", () => {
  const card = buildWorkoutShareCard({
    date: "2026-12-01",
    elapsedSec: 52 * 60 + 10,
    totalLoad: 4320,
    completedSets: 14,
    totalSets: 16,
    records: [
      {
        name: "Жим штанги лёжа",
        prs: { kind: "strength", heaviestKg: 80, heaviestReps: 5, bestSetVolume: 400, estimated1Rm: 93.3 },
      },
    ],
    recordLines: ["Тяга штанги · 90 кг × 6"],
  });
  assert.equal(card.date, "2026-12-01");
  assert.equal(card.elapsedLabel, "52:10");
  assert.match(card.loadLabel, /4320 кг|4\s320 кг/);
  assert.equal(card.setsLabel, "14 из 16");
  assert.equal(card.records.length, 2);
  assert.match(card.records[0]!, /Жим штанги лёжа/);
  assert.match(card.records[0]!, /80 кг/);
  assert.equal(card.records[1], "Тяга штанги · 90 кг × 6");
  assert.deepEqual(Object.keys(card).sort(), ["date", "elapsedLabel", "loadLabel", "records", "setsLabel"]);
});

test("пустые рекорды не подставляют личные поля", () => {
  const card = buildWorkoutShareCard({
    date: "2026-12-02",
    elapsedSec: 600,
    totalLoad: 0,
    completedSets: 3,
    totalSets: 3,
    cardioOnly: true,
    cardioDistanceKm: 5,
    cardioDurationSec: 1800,
  });
  assert.deepEqual(card.records, []);
  assert.match(card.loadLabel, /5/);
  assert.equal("userId" in card, false);
  assert.equal(card.setsLabel, "3 подхода");
});
