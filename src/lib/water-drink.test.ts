import assert from "node:assert/strict";
import { test } from "node:test";
import { waterEntryArgsWithoutDrink } from "./water-entry-query.ts";
import { parseWaterDrink, waterDrinkLabel } from "./water-drink.ts";

test("пустой напиток и вода хранятся как NULL", () => {
  assert.deepEqual(parseWaterDrink(undefined), { ok: true, drink: null });
  assert.deepEqual(parseWaterDrink(null), { ok: true, drink: null });
  assert.deepEqual(parseWaterDrink(""), { ok: true, drink: null });
  assert.deepEqual(parseWaterDrink("water"), { ok: true, drink: null });
  assert.deepEqual(parseWaterDrink("tea"), { ok: true, drink: "tea" });
  assert.deepEqual(parseWaterDrink("coffee"), { ok: true, drink: "coffee" });
});

test("сок и прочий текст не проходят", () => {
  const juice = parseWaterDrink("juice");
  assert.equal(juice.ok, false);
  assert.equal(parseWaterDrink("молоко").ok, false);
  assert.equal(parseWaterDrink(12).ok, false);
});

test("подпись стакана: пустое поле — вода", () => {
  assert.equal(waterDrinkLabel(null), "Вода");
  assert.equal(waterDrinkLabel(undefined), "Вода");
  assert.equal(waterDrinkLabel("tea"), "Чай");
  assert.equal(waterDrinkLabel("coffee"), "Кофе");
});

test("без колонки drink запрос её не выбирает и не пишет", () => {
  const args = waterEntryArgsWithoutDrink("create", {
    data: { userId: "u", date: "2026-12-01", ml: 250, drink: "tea" },
  }) as { data: Record<string, unknown>; select: Record<string, boolean> };
  assert.equal("drink" in args.data, false);
  assert.equal(args.select.ml, true);
  assert.equal("drink" in args.select, false);

  const listed = waterEntryArgsWithoutDrink("findMany", {
    where: { userId: "u" },
    select: { id: true, drink: true },
  }) as { select: Record<string, boolean> };
  assert.equal(listed.select.id, true);
  assert.equal("drink" in listed.select, false);

  const summed = waterEntryArgsWithoutDrink("aggregate", {
    _sum: { ml: true },
  }) as { select?: unknown };
  assert.equal(summed.select, undefined);
});
