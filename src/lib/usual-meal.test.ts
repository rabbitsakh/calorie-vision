import assert from "node:assert/strict";
import test from "node:test";
import { usualMealAt, usualMealChipText, usualMealRepeatInput } from "./usual-meal.ts";

const ZONE = "UTC";

function at(iso: string, name = "Борщ", calories = 320) {
  return {
    name,
    eatenAt: iso,
    calories,
    protein: 12,
    fat: 8,
    carbs: 30,
    portionGrams: 300,
  };
}

test("три среды в 13 часов — подсказка есть, два раза — нет", () => {
  const now = new Date("2026-12-02T13:10:00.000Z");
  const three = [
    at("2026-12-02T13:00:00.000Z", "Борщ"),
    at("2026-11-25T13:20:00.000Z", "борщ"),
    at("2026-11-18T12:40:00.000Z", "БОРЩ"),
  ];
  const hit = usualMealAt(three, now, ZONE);
  assert.ok(hit);
  assert.equal(hit!.name, "Борщ");
  assert.equal(hit!.count, 3);
  assert.equal(hit!.hour, 13);
  assert.equal(hit!.portionGrams, 300);
  assert.equal(usualMealChipText(hit!), "Обычно в 13:00: Борщ. Повторить");
  assert.equal(usualMealAt(three.slice(0, 2), now, ZONE), null);
});

test("другой час и другой день недели подсказку не дают", () => {
  const now = new Date("2026-12-02T13:10:00.000Z");
  const otherHour = [
    at("2026-12-02T18:00:00.000Z"),
    at("2026-11-25T18:00:00.000Z"),
    at("2026-11-18T18:00:00.000Z"),
  ];
  assert.equal(usualMealAt(otherHour, now, ZONE), null);
  const otherDay = [
    at("2026-12-01T13:00:00.000Z"),
    at("2026-11-24T13:00:00.000Z"),
    at("2026-11-17T13:00:00.000Z"),
  ];
  assert.equal(usualMealAt(otherDay, now, ZONE), null);
});

test("повтор берёт граммы и КБЖУ последнего такого сохранения", () => {
  const now = new Date("2026-12-02T13:10:00.000Z");
  const hit = usualMealAt(
    [
      at("2026-11-18T13:00:00.000Z", "борщ", 200),
      at("2026-11-25T13:00:00.000Z", "борщ", 250),
      { ...at("2026-12-02T13:00:00.000Z", "Борщ", 330), portionGrams: 280, protein: 14 },
    ],
    now,
    ZONE,
  );
  assert.ok(hit);
  const body = usualMealRepeatInput(hit!, {
    date: "2026-12-02",
    eatenAt: "2026-12-02T13:10:00.000Z",
    mealType: "LUNCH",
    clientRequestId: "req-1",
  });
  assert.equal(body.dishName, "Борщ");
  assert.equal(body.calories, 330);
  assert.equal(body.portionGrams, 280);
  assert.equal(body.protein, 14);
  assert.equal(body.mealType, "LUNCH");
  assert.equal(body.clientRequestId, "req-1");
});
