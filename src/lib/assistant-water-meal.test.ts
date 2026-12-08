import assert from "node:assert/strict";
import test from "node:test";
import { runAssistantMealFixture } from "./assistant-meal-pipeline.ts";
import {
  isPlainWaterDishName,
  mergePlainWater,
  plainWaterMlFromText,
  replyFromMealCard,
  stripFluffyOpener,
} from "./assistant-water-meal.ts";

process.env.ASSISTANT_MEAL_TELEMETRY = "0";

test("обычная вода в миллилитрах, пиво не вода", () => {
  assert.equal(plainWaterMlFromText("выпил 4,5 литра пива, поел форели и добавь 4,5 литра воды"), 4500);
  assert.equal(plainWaterMlFromText("запиши 250 мл воды"), 250);
  assert.equal(plainWaterMlFromText("воды 1,5 л"), 1500);
  assert.equal(plainWaterMlFromText("выпил 3 литра светлого пива"), null);
  assert.equal(isPlainWaterDishName("Вода (4500 мл)"), true);
  assert.equal(isPlainWaterDishName("Вода (4500 г)"), true);
  assert.equal(isPlainWaterDishName("Пиво светлое (4500 мл)"), false);
  assert.equal(isPlainWaterDishName("кокосовая вода"), false);
});

test("еда и вода: вода в waterMl, ккал текста совпадают с карточкой", async () => {
  const user = "выпил 4,5 литра пива, поел форели и добавь 4,5 литра воды";
  const raw = [
    "Разнообразие впечатляет:",
    "- Пиво светлое (4500 мл): 1800 ккал, белки 15 г, жиры 0 г, углеводы 105 г",
    "- Форель (150 г): 210 ккал, белки 30 г, жиры 8 г, углеводы 0 г",
    "- Вода 4,5 л",
  ].join("\n");
  const out = await runAssistantMealFixture({ rawReply: raw, userMessage: user });
  assert.equal(out.actions?.waterMl, 4500);
  assert.equal(out.card.some((meal) => /вод/i.test(meal.name) && !/форел/i.test(meal.name)), false);
  assert.ok(out.card.some((meal) => /пив/i.test(meal.name)));
  assert.ok(out.card.some((meal) => /форел/i.test(meal.name)));
  assert.equal(out.actions?.mealGap, undefined);
  assert.doesNotMatch(out.reply, /Разнообразие впечатляет/);
  assert.match(out.reply, /Вода — 4,5 л/);
  for (const meal of out.card) {
    if (meal.kcal == null) continue;
    assert.match(out.reply, new RegExp(String(Math.round(meal.kcal))));
  }
  const trout = out.card.find((meal) => /форел/i.test(meal.name));
  assert.ok(trout);
  if (trout?.kcal != null && trout.kcal !== 210) {
    assert.doesNotMatch(out.reply, /210 ккал/);
  }
});

test("ответ строится из карточки, зачин срезается", () => {
  const reply = replyFromMealCard({
    meals: [{ name: "Форель", kcal: 338, protein: 42, fat: 16, carbs: 0 }],
    waterMl: 4500,
  });
  assert.equal(reply, "Форель — 338 ккал, Б 42 Ж 16 У 0\nВода — 4,5 л");
  assert.equal(stripFluffyOpener("Разнообразие впечатляет: осталось белок."), "осталось белок.");
  const merged = mergePlainWater(
    { meals: [{ name: "Форель", kcal: 338 }, { name: "Вода", kcal: 0 }] },
    "поел форели и добавь 4,5 литра воды",
  );
  assert.equal(merged?.waterMl, 4500);
  assert.deepEqual(merged?.meals?.map((meal) => meal.name), ["Форель"]);
});
