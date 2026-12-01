import assert from "node:assert/strict";
import test from "node:test";
import {
  gramsFromDelta,
  gramsFromFactor,
  scaleMacrosByFactor,
  scalePortionFromBaseline,
} from "./portion-adjust.ts";

const baseline = {
  calories: 200,
  protein: 10,
  fat: 8,
  carbs: 20,
  portionGrams: 100,
};

test("множители и границы порции считаются от исходных граммов", () => {
  assert.equal(gramsFromFactor(100, 0.5), 50);
  assert.equal(gramsFromFactor(100, 1.5), 150);
  assert.equal(gramsFromFactor(100, 2), 200);
  assert.equal(gramsFromFactor(600, 2), 1000);
  assert.equal(gramsFromFactor(12, 0.5), 10);
  assert.equal(gramsFromDelta(180, 50), 230);
  assert.equal(gramsFromDelta(40, -50), 10);
  const scaled = scalePortionFromBaseline(baseline, 50);
  assert.equal(scaled?.calories, 100);
  assert.equal(scaled?.protein, 5);
  assert.equal(scaled?.portionGrams, 50);
  const doubled = scalePortionFromBaseline(baseline, gramsFromFactor(baseline.portionGrams, 2));
  assert.equal(doubled?.calories, 400);
});

test("без граммов множитель меняет КБЖУ и не требует порции", () => {
  const half = scaleMacrosByFactor({ calories: 180, protein: 9, fat: 6, carbs: 12 }, 0.5);
  assert.equal(half.calories, 90);
  assert.equal(half.protein, 4.5);
  assert.equal("portionGrams" in half, false);
  const twice = scaleMacrosByFactor({ calories: 80 }, 2);
  assert.equal(twice.calories, 160);
});
