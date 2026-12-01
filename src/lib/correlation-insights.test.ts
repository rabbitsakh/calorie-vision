import assert from "node:assert/strict";
import { test } from "node:test";
import { shiftDateKey } from "./dates.ts";
import {
  lateDinnerInsight,
  pickCorrelationInsight,
  proteinGymInsight,
  waterWeightInsight,
  type CorrelationDay,
} from "./correlation-insights.ts";

function day(index: number, patch: Partial<CorrelationDay> = {}): CorrelationDay {
  return {
    date: shiftDateKey("2026-01-01", index),
    protein: 80,
    gym: false,
    waterMl: 0,
    waterGoalMl: 2500,
    weightKg: null,
    lateDinner: false,
    calories: 1800,
    ...patch,
  };
}

function span(count: number, patch: (index: number) => Partial<CorrelationDay> = () => ({})): CorrelationDay[] {
  return Array.from({ length: count }, (_, index) => day(index, patch(index)));
}

test("белок и зал молчит, когда мало дней или мало дней в группе", () => {
  assert.equal(proteinGymInsight(span(10, (index) => ({ gym: index % 2 === 0 }))), null);
  assert.equal(
    proteinGymInsight(span(14, (index) => ({ gym: index < 3, protein: index < 3 ? 100 : 70 }))),
    null,
  );
});

test("белок и зал сравнивает группы от 4 дней", () => {
  const insight = proteinGymInsight(
    span(14, (index) => ({
      gym: index < 6,
      protein: index < 6 ? 120 : 80,
    })),
  );
  assert.equal(insight?.id, "protein-gym");
  assert.match(insight?.body ?? "", /120 г/);
  assert.match(insight?.body ?? "", /80 г/);
});

test("вода и вес молчит без трёх недель пар и без групп", () => {
  assert.equal(waterWeightInsight(span(14)), null);
  const thin = span(20, (index) => ({
    waterMl: index % 2 === 0 ? 2600 : 1000,
    weightKg: 70,
  }));
  assert.equal(waterWeightInsight(thin.slice(0, 10)), null);
});

test("вода и вес говорит только как наблюдение", () => {
  const days = span(21, (index) => ({
    waterMl: index % 2 === 0 ? 2600 : 1200,
    weightKg: 80 - index * 0.05,
  }));
  const insight = waterWeightInsight(days);
  assert.equal(insight?.id, "water-weight");
  assert.match(insight?.body ?? "", /наблюдение по вашим записям/);
  assert.doesNotMatch(insight?.body ?? "", /здоров/i);
});

test("поздний ужин молчит на короткой истории", () => {
  assert.equal(
    lateDinnerInsight(span(8, (index) => ({ lateDinner: index % 2 === 0 }))),
    null,
  );
});

test("поздний ужин сравнивает калории следующего дня", () => {
  const insight = lateDinnerInsight(
    span(16, (index) => ({
      lateDinner: index % 2 === 0,
      calories: index % 2 === 0 ? 1600 : 2200,
    })),
  );
  assert.equal(insight?.id, "late-dinner");
  assert.match(insight?.body ?? "", /21:00/);
});

test("за раз выбирается одна связка", () => {
  const days = span(21, (index) => ({
    gym: index < 8,
    protein: index < 8 ? 130 : 70,
    waterMl: index % 2 === 0 ? 2800 : 1000,
    weightKg: 75 - index * 0.02,
    lateDinner: index % 2 === 1,
    calories: 1900 + (index % 2) * 400,
  }));
  const picked = pickCorrelationInsight(days);
  assert.equal(picked?.id, "protein-gym");
  assert.equal(proteinGymInsight(days)?.id, "protein-gym");
  assert.ok(waterWeightInsight(days));
  assert.ok(lateDinnerInsight(days));
});
