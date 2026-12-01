import assert from "node:assert/strict";
import test from "node:test";
import { buildDayCardCopy, dayCardVariant, resolveDayCalorieGoal } from "./day-card.ts";

const today = "2026-12-01";

test("dayCardVariant: сегодня, прошлое и день впереди", () => {
  assert.equal(dayCardVariant(today, today), "today");
  assert.equal(dayCardVariant("2026-11-30", today), "past");
  assert.equal(dayCardVariant("2026-12-02", today), "ahead");
});

test("buildDayCardCopy: сегодня — осталось и кнопка, вчера — итог без призыва", () => {
  const now = buildDayCardCopy({
    selectedDate: today,
    today,
    calories: 1240,
    calorieTarget: 2100,
    dateLabel: "30 ноября 2026 г.",
  });
  assert.equal(now.variant, "today");
  assert.equal(now.eyebrow, "Сегодня");
  assert.equal(now.eatenText, "1\u00a0240");
  assert.equal(now.goalText, "2\u00a0100");
  assert.equal(now.accent, "Осталось 860 ккал");
  assert.equal(now.showAction, true);

  const past = buildDayCardCopy({
    selectedDate: "2026-11-30",
    today,
    calories: 2300,
    calorieTarget: 2100,
    dateLabel: "30 ноября 2026 г.",
  });
  assert.equal(past.eyebrow, "30 ноября 2026 г.");
  assert.equal(past.accent, "Итог");
  assert.equal(past.showAction, false);
  assert.equal(past.eatenText, "2\u00a0300");
  assert.equal(past.goalText, "2\u00a0100");
});

test("buildDayCardCopy: сверх цели и день без нормы", () => {
  const over = buildDayCardCopy({
    selectedDate: today,
    today,
    calories: 2300,
    calorieTarget: 2100,
    dateLabel: today,
  });
  assert.equal(over.accent, "Сверх цели на 200 ккал");
  const empty = buildDayCardCopy({
    selectedDate: today,
    today,
    calories: 0,
    calorieTarget: null,
    dateLabel: today,
  });
  assert.equal(empty.goalText, "—");
  assert.equal(empty.accent, "Осталось — укажите вес");
  const ahead = buildDayCardCopy({
    selectedDate: "2026-12-02",
    today,
    calories: 0,
    calorieTarget: 2100,
    dateLabel: "2 декабря 2026 г.",
  });
  assert.equal(ahead.accent, "Впереди");
  assert.equal(ahead.showAction, false);
});

test("resolveDayCalorieGoal совпадает для любой даты: база, запас и зал", () => {
  assert.equal(
    resolveDayCalorieGoal({
      targetCalories: 2000,
      training: { trainingDay: true, baseCalories: 2000, calorieBonusKcal: 180 },
      holiday: false,
    }),
    2180,
  );
  assert.equal(
    resolveDayCalorieGoal({ targetCalories: 2000, training: null, holiday: true }),
    Math.round(2000 * 1.12),
  );
  assert.equal(resolveDayCalorieGoal({ targetCalories: null, holiday: false }), null);
});
