import assert from "node:assert/strict";
import test from "node:test";
import { isDrinkMeal, rainbowCaption, rainbowColors, rainbowFilled } from "./food-rainbow.ts";

test("борщ даёт красный и зелёный", () => {
  const colors = rainbowColors([{ name: "Борщ" }]);
  assert.equal(colors.has("red"), true);
  assert.equal(colors.has("green"), true);
  assert.deepEqual(rainbowFilled([{ name: "Борщ" }]), ["green", "red"]);
});

test("кофе и вода не красят неделю", () => {
  assert.equal(isDrinkMeal("кофе"), true);
  assert.equal(rainbowColors([{ name: "Кофе" }, { name: "вода" }, { name: "яблочный сок" }]).size, 0);
});

test("черника — фиолетовый", () => {
  assert.deepEqual(rainbowFilled([{ name: "Черника" }]), ["purple"]);
});

test("винегрет и оливье собирают несколько цветов, подпись без оценки", () => {
  const vinegret = rainbowColors([{ name: "Винегрет" }]);
  assert.equal(vinegret.has("purple"), true);
  assert.equal(vinegret.has("orange"), true);
  assert.equal(vinegret.has("green"), true);
  const olivier = rainbowColors([{ name: "Оливье" }]);
  assert.equal(olivier.has("green"), true);
  assert.equal(olivier.has("orange"), true);
  assert.equal(olivier.has("yellow"), true);
  assert.equal(rainbowCaption(3), "3 из 5 цветов на этой неделе");
  assert.equal(rainbowCaption(0), "0 из 5 цветов на этой неделе");
});

test("незнакомое блюдо и клетчатка сами по себе цвет не придумывают", () => {
  assert.equal(rainbowColors([{ name: "Сырники", fiber: 4 }]).size, 0);
  assert.equal(rainbowColors([{ name: "Овощи тушёные", fiber: 4 }]).has("green"), true);
});
