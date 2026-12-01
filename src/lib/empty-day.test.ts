import assert from "node:assert/strict";
import test from "node:test";
import { NEWBIE_FOODS, emptyDayMode } from "./empty-day.ts";

test("состояние пустого дня", () => {
  assert.equal(emptyDayMode({ totalMealEntries: 0, yesterdayHasMeals: false }), "newbie");
  assert.equal(emptyDayMode({ totalMealEntries: 4, yesterdayHasMeals: false }), "no-yesterday");
  assert.equal(emptyDayMode({ totalMealEntries: null, yesterdayHasMeals: false }), "no-yesterday");
  assert.equal(emptyDayMode({ totalMealEntries: 0, yesterdayHasMeals: true }), "copy-yesterday");
  assert.equal(emptyDayMode({ totalMealEntries: 3, yesterdayHasMeals: true }), "copy-yesterday");
  assert.equal(NEWBIE_FOODS.length, 3);
  assert.ok(NEWBIE_FOODS.every((food) => food.name && food.query));
});
