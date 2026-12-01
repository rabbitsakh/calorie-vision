import assert from "node:assert/strict";
import test from "node:test";
import {
  DAILY_PUSH_BUDGET,
  budgetRemaining,
  capDailyReminders,
  closeDayHour,
  collapseReminderSchedule,
  pickCloseDaySource,
  rankDueReminders,
} from "./push-budget.ts";
import { quietFirstRunPrefs, type ReminderKind } from "./push-reminder-schedule.ts";

const quiet = quietFirstRunPrefs();

test("тихие настройки сливают вечер в одно «Закрыть день» в 20:00", () => {
  const slots = collapseReminderSchedule(quiet);
  const close = slots.filter((slot) => slot.kind === "close_day");
  assert.equal(close.length, 1);
  assert.equal(close[0]?.hour, 20);
  assert.ok(close[0]?.sources?.includes("dinner"));
  assert.ok(close[0]?.sources?.includes("streak"));
  assert.ok(close[0]?.sources?.includes("checkin"));
  assert.ok(!slots.some((slot) => slot.kind === "dinner" || slot.kind === "streak" || slot.kind === "checkin"));
  assert.ok(slots.some((slot) => slot.kind === "lunch"));
});

test("час чек-ина и самый поздний явный час", () => {
  assert.equal(closeDayHour({ checkin: { enabled: true, hour: 21 }, dinner: { enabled: true, hour: 18 } }), 21);
  assert.equal(closeDayHour({ dinner: { enabled: true, hour: 19 }, checkin: { enabled: false } }), 19);
  assert.equal(closeDayHour({ dinner: { enabled: false }, streak: { enabled: false }, checkin: { enabled: false }, water_evening: { enabled: false }, calories: { enabled: false }, evening_summary: { enabled: false } }), 20);
});

test("в 20:00 уходит только «Закрыть день», обед остаётся в 13", () => {
  const evening = rankDueReminders(20, 3, quiet);
  assert.deepEqual(evening.map((slot) => slot.kind), ["close_day"]);
  assert.deepEqual(rankDueReminders(18, 3, quiet).map((slot) => slot.kind), []);
  assert.deepEqual(rankDueReminders(13, 3, quiet).map((slot) => slot.kind), ["lunch"]);
  assert.deepEqual(rankDueReminders(21, 3, quiet).map((slot) => slot.kind), []);
});

test("бюджет не больше трёх, уже отправленные уменьшают остаток", () => {
  assert.equal(DAILY_PUSH_BUDGET, 3);
  assert.equal(budgetRemaining(0), 3);
  assert.equal(budgetRemaining(2), 1);
  assert.equal(budgetRemaining(3), 0);
  assert.equal(budgetRemaining(8), 0);
  const capped = capDailyReminders(collapseReminderSchedule(quiet));
  assert.equal(capped.length, 3);
  assert.equal(capped[0]?.kind, "close_day");
  assert.ok(capped.some((slot) => slot.kind === "lunch"));
});

test("разные наборы: выключенный ужин не входит, вода вечером входит только если включена", () => {
  const mealsOnly = collapseReminderSchedule({
    breakfast: { enabled: true, hour: 8 },
    lunch: { enabled: false },
    dinner: { enabled: true, hour: 19 },
    streak: { enabled: false },
    checkin: { enabled: false },
    water_evening: { enabled: false },
    calories: { enabled: false },
    evening_summary: { enabled: false },
    water_midday: { enabled: false },
    gym: { enabled: false },
    weekly: { enabled: false },
    reactivation: { enabled: false },
    unlogged_dinner: { enabled: false },
  });
  const close = mealsOnly.find((slot) => slot.kind === "close_day");
  assert.deepEqual(close?.sources, ["dinner"]);
  assert.equal(close?.hour, 19);
  assert.ok(mealsOnly.some((slot) => slot.kind === "breakfast"));
  assert.ok(!mealsOnly.some((slot) => slot.kind === "lunch"));
});

test("текст «Закрыть день» берёт самый полезный живой вид", () => {
  const sources: ReminderKind[] = ["calories", "streak", "checkin", "dinner"];
  const picked = pickCloseDaySource(sources, (kind) => {
    if (kind === "streak") return null;
    if (kind === "calories") return "калории";
    if (kind === "checkin") return "настроение";
    return null;
  });
  assert.equal(picked?.kind, "checkin");
  assert.equal(picked?.payload, "настроение");
  assert.equal(pickCloseDaySource(sources, () => null), null);
});

test("понедельник в 9:00 не смешивается с вечером", () => {
  const monday = rankDueReminders(9, 1, quiet);
  assert.deepEqual(monday.map((slot) => slot.kind), ["weekly"]);
  assert.deepEqual(rankDueReminders(9, 2, quiet), []);
});
