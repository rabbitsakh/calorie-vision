import assert from "node:assert/strict";
import test from "node:test";
import { plateBalance, plateIsVisible } from "./food-plate.ts";

test("салат — овощи, тарелка видна", () => {
  const plate = plateBalance({ name: "Салат из огурцов", calories: 80, fiber: 3, protein: 2, carbs: 8 });
  assert.equal(plate.confidence, "high");
  assert.equal(plateIsVisible(plate), true);
  assert.ok(plate.vegetables >= 0.8);
  assert.equal(plate.hint, "больше белка");
});

test("курица с рисом — белок и гарнир, просит овощи", () => {
  const plate = plateBalance({
    name: "Курица с рисом",
    calories: 520,
    protein: 35,
    fat: 12,
    carbs: 55,
    grams: 350,
  });
  assert.equal(plate.confidence, "high");
  assert.ok(plate.protein > 0.3);
  assert.ok(plate.side > 0.3);
  assert.equal(plate.vegetables, 0);
  assert.equal(plate.hint, "больше овощей");
});

test("торт — низкая уверенность, тарелки нет", () => {
  const plate = plateBalance({
    name: "Торт наполеон",
    calories: 450,
    protein: 5,
    fat: 22,
    carbs: 48,
    grams: 150,
  });
  assert.equal(plate.confidence, "low");
  assert.equal(plateIsVisible(plate), false);
  assert.equal(plate.hint, null);
});

test("смешанный обед собирает три сектора", () => {
  const plate = plateBalance({
    name: "Обед",
    calories: 640,
    items: [
      { name: "салат", grams: 150, fiber: 3 },
      { name: "курица", grams: 120, protein: 28 },
      { name: "рис", grams: 150, carbs: 40 },
    ],
  });
  assert.equal(plate.confidence, "high");
  assert.ok(plate.vegetables > 0.2);
  assert.ok(plate.protein > 0.15);
  assert.ok(plate.side > 0.2);
  assert.equal(plate.hint, null);
});

test("кофе без еды тарелку не рисует", () => {
  const plate = plateBalance({ name: "Кофе", calories: 5, protein: 0, fat: 0, carbs: 0 });
  assert.equal(plate.confidence, "low");
});
