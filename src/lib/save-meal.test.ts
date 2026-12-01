import assert from "node:assert/strict";
import { test } from "node:test";
import { parseEatenAt } from "./eaten-at.ts";
import { buildMealCreateData, validateSaveMealInput } from "./save-meal.ts";

test("parseEatenAt accepts ISO strings", () => {
  const iso = "2026-08-19T12:30:00.000Z";
  const parsed = parseEatenAt(iso);
  assert.ok(parsed instanceof Date);
  assert.equal(parsed!.toISOString(), iso);
});

test("parseEatenAt rejects invalid strings", () => {
  assert.equal(parseEatenAt("not-a-date"), undefined);
});

test("validateSaveMealInput rejects bad eatenAt", () => {
  const result = validateSaveMealInput({
    date: "2026-08-19",
    dishName: "Суп",
    calories: 200,
    eatenAt: "bad",
  });
  assert.equal(result.error, "Некорректное время приёма пищи");
});

test("buildMealCreateData не падает без голода и пишет только 1–5", () => {
  const plain = buildMealCreateData(
    "user-1",
    { date: "2026-08-19", dishName: "Суп", calories: 180 },
    "2026-08-19",
  );
  assert.equal(plain.hungerBefore, undefined);
  assert.equal(plain.hungerAfter, undefined);

  const withHunger = buildMealCreateData(
    "user-1",
    { date: "2026-08-19", dishName: "Суп", calories: 180, hungerBefore: 4, hungerAfter: 2 },
    "2026-08-19",
  );
  assert.equal(withHunger.hungerBefore, 4);
  assert.equal(withHunger.hungerAfter, 2);

  const junk = buildMealCreateData(
    "user-1",
    { date: "2026-08-19", dishName: "Суп", calories: 180, hungerBefore: "много", hungerAfter: 9 },
    "2026-08-19",
  );
  assert.equal(junk.hungerBefore, undefined);
  assert.equal(junk.hungerAfter, undefined);
});

test("validateSaveMealInput отвергает голод вне 1–5 и принимает пустое", () => {
  const ok = validateSaveMealInput({
    date: "2026-08-19",
    dishName: "Суп",
    calories: 180,
  });
  assert.equal(ok.error, undefined);
  assert.equal(ok.date, "2026-08-19");

  const empty = validateSaveMealInput({
    date: "2026-08-19",
    dishName: "Суп",
    calories: 180,
    hungerBefore: null,
    hungerAfter: null,
  });
  assert.equal(empty.error, undefined);

  const bad = validateSaveMealInput({
    date: "2026-08-19",
    dishName: "Суп",
    calories: 180,
    hungerBefore: 0,
  });
  assert.equal(bad.error, "Голод до еды — число от 1 до 5");
});

test("buildMealCreateData stores eatenAt when provided", () => {
  const iso = "2026-08-19T09:15:00.000Z";
  const data = buildMealCreateData(
    "user-1",
    {
      date: "2026-08-19",
      dishName: "Овсянка",
      calories: 320,
      eatenAt: iso,
    },
    "2026-08-19",
  );
  assert.ok(data.eatenAt instanceof Date);
  assert.equal(data.eatenAt!.toISOString(), iso);
});
