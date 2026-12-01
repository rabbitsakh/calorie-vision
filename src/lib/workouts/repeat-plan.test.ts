import assert from "node:assert/strict";
import test from "node:test";
import { estimateSessionEnergy } from "./energy.ts";
import {
  defaultFinishIncompleteChoice,
  planHintLabel,
  repeatSetsFromSource,
  setIdsToDropOnFinish,
} from "./repeat-plan.ts";
import { buildSessionSummary } from "./session-summary.ts";
import { estimateSessionBurnKcal } from "../workout-day-burn.ts";

const source = [
  { weightKg: 60, reps: 8, setType: "working", rpe: 7 },
  { weightKg: 60, reps: 8, setType: "working", rpe: null },
];

test("повтор создаёт все подходы невыполненными и с прошлым весом", () => {
  const sets = repeatSetsFromSource(source);
  assert.equal(sets.length, 2);
  assert.ok(sets.every((set) => set.completed === false));
  assert.equal(sets[0]?.weightKg, 60);
  assert.equal(sets[0]?.reps, 8);
  assert.equal(planHintLabel({ completed: false, weightKg: 60, reps: 8 }), "прошлый раз: 60×8");
  assert.equal(planHintLabel({ completed: true, weightKg: 60, reps: 8 }), null);
});

test("энергия и итог не считают невыполненные подходы", () => {
  const skipped = estimateSessionEnergy({
    weightKg: 70,
    elapsedSec: 0,
    exercises: [
      { name: "Присед", kind: "strength", sets: [{ completed: false }, { completed: false }] },
    ],
  });
  const one = estimateSessionEnergy({
    weightKg: 70,
    elapsedSec: 0,
    exercises: [
      {
        name: "Присед",
        kind: "strength",
        sets: [{ completed: true }, { completed: false }],
      },
    ],
  });
  assert.equal(skipped.kcal, 0);
  assert.ok(one.kcal > 0);

  const burn = estimateSessionBurnKcal({
    weightKg: 70,
    elapsedSec: 0,
    exercises: [{ name: "Присед", kind: "strength", sets: [{ completed: false }] }],
  });
  assert.equal(burn, 0);

  const card = buildSessionSummary({
    date: "2026-12-01",
    elapsedSec: 600,
    totalLoad: 480,
    cardioDistanceKm: 0,
    cardioDurationSec: 0,
    cardioOnly: false,
    deltaPctVsPrevious: null,
    deltaPctVsTarget: null,
    previousLoad: 0,
    targetLoad: 0,
    exercises: [
      { name: "Жим", load: 480, setCount: 2, completedCount: 1 },
    ],
  });
  assert.equal(card.completedSets, 1);
  assert.equal(card.totalSets, 2);
});

test("завершение по умолчанию удаляет невыполненные", () => {
  const exercises = [
    {
      sets: [
        { id: "a", completed: true },
        { id: "b", completed: false },
      ],
    },
  ];
  assert.equal(defaultFinishIncompleteChoice(), "drop");
  assert.deepEqual(setIdsToDropOnFinish(exercises, "drop"), ["b"]);
  assert.deepEqual(setIdsToDropOnFinish(exercises, "keep"), []);
});
