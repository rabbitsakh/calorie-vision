import assert from "node:assert/strict";
import { test } from "node:test";
import { waterHabitCaption, waterScaleMarks } from "./water-scale.ts";

test("подпись привычки появляется на 1,5 л и молчит, когда цель уже взята", () => {
  assert.equal(waterHabitCaption(1400, 2500), null);
  assert.equal(waterHabitCaption(1500, 2500), "День по воде засчитан, до цели ещё 1 л");
  assert.equal(waterHabitCaption(1800, 2500), "День по воде засчитан, до цели ещё 0,7 л");
  assert.equal(waterHabitCaption(2500, 2500), null);
  assert.equal(waterHabitCaption(1500, 1200), null);
});

test("на шкале две разные отметки", () => {
  const marks = waterScaleMarks(1000, 2500, 1500);
  assert.ok(marks.habitPct < marks.goalPct);
  assert.ok(marks.fillPct < marks.habitPct);
});
