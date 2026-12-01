import assert from "node:assert/strict";
import test from "node:test";
import {
  buildMealTemplatePayload,
  mealsForTemplateInsert,
  readTemplateScope,
} from "./meal-template.ts";

const breakfast = {
  dishName: "Овсянка",
  calories: 280,
  mealType: "BREAKFAST",
};

test("шаблон без scope считается дневным и вставляется как был", () => {
  assert.equal(readTemplateScope({ meals: [breakfast] }), "day");
  assert.equal(readTemplateScope(null), "day");
  assert.equal(readTemplateScope({ scope: "week" }), "day");
  const inserted = mealsForTemplateInsert({ meals: [breakfast] }, "LUNCH");
  assert.equal(inserted[0]?.mealType, "BREAKFAST");
});

test("набор приёма сериализуется со scope и вставляется в текущий приём", () => {
  const payload = buildMealTemplatePayload([breakfast], "BREAKFAST");
  assert.equal(payload.scope, "meal");
  assert.equal(payload.mealType, "BREAKFAST");
  assert.equal(readTemplateScope(payload), "meal");
  const tomorrow = mealsForTemplateInsert(payload, "BREAKFAST");
  assert.equal(tomorrow[0]?.dishName, "Овсянка");
  assert.equal(tomorrow[0]?.mealType, "BREAKFAST");
  const atLunch = mealsForTemplateInsert(payload, "LUNCH");
  assert.equal(atLunch[0]?.mealType, "LUNCH");
});
