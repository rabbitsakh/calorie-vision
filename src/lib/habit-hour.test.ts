import assert from "node:assert/strict";
import test from "node:test";
import { habitHourPrompt, habitMealHours, medianHour } from "./habit-hour.ts";

const now = new Date("2026-12-15T12:00:00.000Z");

function at(iso: string, mealType: "BREAKFAST" | "LUNCH" | "DINNER" = "LUNCH") {
  return { mealType, eatenAt: iso, createdAt: iso };
}

test("мало записей — без предложения", () => {
  const entries = [1, 2, 3, 4].map((day) =>
    at(`2026-12-${String(day).padStart(2, "0")}T10:00:00.000Z`),
  );
  assert.equal(habitMealHours({ entries, mealType: "LUNCH", timeZone: "Europe/Moscow", now }), null);
  assert.equal(medianHour([]), null);
});

test("медиана не сдвигается одним выбросом", () => {
  const regular = [1, 2, 3, 4].map((day) => at(`2026-12-${String(10 + day).padStart(2, "0")}T11:00:00.000Z`));
  const outlier = at("2026-12-14T00:00:00.000Z");
  const hour = habitMealHours({
    entries: [...regular, outlier],
    mealType: "LUNCH",
    timeZone: "Europe/Moscow",
    now,
  });
  assert.equal(hour, 14);
});

test("час считается в часовом поясе, старые записи не входят", () => {
  const entries = [1, 2, 3, 4, 5].map((day) =>
    at(`2026-12-${String(day + 9).padStart(2, "0")}T11:00:00.000Z`),
  );
  assert.equal(
    habitMealHours({ entries, mealType: "LUNCH", timeZone: "Europe/Moscow", now }),
    14,
  );
  assert.equal(
    habitMealHours({ entries, mealType: "LUNCH", timeZone: "Asia/Vladivostok", now }),
    21,
  );
  const stale = [1, 2, 3, 4, 5].map((day) => at(`2026-11-${String(day).padStart(2, "0")}T11:00:00.000Z`));
  assert.equal(
    habitMealHours({ entries: stale, mealType: "LUNCH", timeZone: "Europe/Moscow", now }),
    null,
  );
});

test("текст кнопки", () => {
  assert.equal(habitHourPrompt("LUNCH", 14), "Обычно вы обедаете в 14 — напоминать в 14?");
  assert.equal(habitHourPrompt("BREAKFAST", 8), "Обычно вы завтракаете в 08 — напоминать в 08?");
});
