import assert from "node:assert/strict";
import test from "node:test";
import { CALORIE_GOAL_CORRIDOR_RATIO } from "./diet.ts";
import {
  calorieBarFill,
  countDaysInCalorieGoal,
  threeAxisLabelIndices,
  weightChangeBadge,
  weightPeriodPhrase,
} from "./juicy-progress.ts";

test("плашка веса: снижение акцентом, набор нейтральный", () => {
  assert.equal(weightPeriodPhrase("week"), "за неделю");
  assert.equal(weightPeriodPhrase("month"), "за месяц");
  assert.equal(weightPeriodPhrase("quarter"), "за 90 дней");
  assert.deepEqual(weightChangeBadge(-1.74, "month"), {
    text: "−1,7 кг за месяц",
    tone: "loss",
  });
  assert.deepEqual(weightChangeBadge(0.8, "week"), {
    text: "+0,8 кг за неделю",
    tone: "neutral",
  });
  assert.equal(weightChangeBadge(0, "week")?.tone, "neutral");
  assert.equal(weightChangeBadge(null, "month"), null);
  assert.equal(weightChangeBadge(Number.NaN, "month"), null);
});

test("дни в цели считают коридор волны 5", () => {
  const target = 2000;
  const edge = target * (1 + CALORIE_GOAL_CORRIDOR_RATIO);
  const days = [
    { calories: target },
    { calories: edge },
    { calories: edge + 50 },
    { calories: 0 },
  ];
  assert.equal(countDaysInCalorieGoal(days, target), 2);
  assert.equal(countDaysInCalorieGoal(days, null), null);
  assert.equal(countDaysInCalorieGoal(days, 0), null);
});

test("ось веса — три даты, столбцы знают сегодняшний", () => {
  assert.deepEqual(threeAxisLabelIndices(0), []);
  assert.deepEqual(threeAxisLabelIndices(1), [0]);
  assert.deepEqual(threeAxisLabelIndices(2), [0, 1]);
  assert.deepEqual(threeAxisLabelIndices(7), [0, 3, 6]);
  assert.deepEqual(threeAxisLabelIndices(30), [0, 15, 29]);
  assert.equal(calorieBarFill({ date: "2026-12-01", today: "2026-11-30", overTarget: false }), "gradient");
  assert.equal(calorieBarFill({ date: "2026-12-01", today: "2026-12-01", overTarget: false }), "today");
  assert.equal(calorieBarFill({ date: "2026-12-01", today: "2026-12-01", overTarget: true }), "today-over");
});
