import assert from "node:assert/strict";
import test from "node:test";
import {
  applyStarterQuest,
  emptyStarterSignals,
  mergeStarterSignals,
  pickStarterQuest,
  registrationDayIndex,
  type StarterSignals,
} from "./starter-quests.ts";

function signals(partial: Partial<StarterSignals> = {}): StarterSignals {
  return { ...emptyStarterSignals(), ...partial };
}

test("день регистрации и часовой пояс", () => {
  const noon = "2026-12-01T12:00:00.000Z";
  assert.equal(registrationDayIndex(noon, "2026-12-01", "Europe/Moscow"), 0);
  assert.equal(registrationDayIndex(noon, "2026-12-08", "Europe/Moscow"), 7);
  const late = "2026-12-01T20:30:00.000Z";
  assert.equal(registrationDayIndex(late, "2026-12-02", "Europe/Moscow"), 1);
  assert.equal(registrationDayIndex(late, "2026-12-02", "Asia/Vladivostok"), 0);
  assert.equal(registrationDayIndex(null, "2026-12-02", "Europe/Moscow"), null);
});

test("квест выбирается по дню", () => {
  const none = signals();
  assert.equal(pickStarterQuest(0, none)?.id, "photo_meal");
  assert.equal(pickStarterQuest(0, none)?.carried, false);
  assert.equal(pickStarterQuest(1, signals({ photo_meal: true }))?.id, "water_goal");
  assert.equal(pickStarterQuest(3, signals({
    photo_meal: true,
    water_goal: true,
    repeat_yesterday: true,
  }))?.id, "log_weight");
  assert.equal(pickStarterQuest(6, signals({
    photo_meal: true,
    water_goal: true,
    repeat_yesterday: true,
    log_weight: true,
    move: true,
    open_progress: true,
  }))?.id, "week_summary");
  assert.equal(pickStarterQuest(7, none), null);
  assert.equal(pickStarterQuest(null, none), null);
});

test("пропущенный квест переходит на следующий день", () => {
  const missedPhoto = pickStarterQuest(2, signals());
  assert.equal(missedPhoto?.id, "photo_meal");
  assert.equal(missedPhoto?.carried, true);
  assert.equal(missedPhoto?.done, false);

  const caughtUp = pickStarterQuest(2, signals({ photo_meal: true }));
  assert.equal(caughtUp?.id, "water_goal");
  assert.equal(caughtUp?.carried, true);

  const allEarlyDone = pickStarterQuest(1, signals({ photo_meal: true, water_goal: true }));
  assert.equal(allEarlyDone?.id, "water_goal");
  assert.equal(allEarlyDone?.done, true);
});

test("стартовый квест заменяет один обычный", () => {
  const regular = [
    { id: "log_meal", title: "Записать приём", done: false, doneHint: "еда" },
    { id: "drink_water", title: "Дойти по воде", done: false, doneHint: "вода" },
    { id: "gym_today", title: "Тренировка", done: false, doneHint: "зал", bonus: true },
  ];
  const photo = applyStarterQuest(regular, {
    id: "photo_meal",
    title: "Сфотографируй приём",
    doneHint: "фото",
    done: false,
    carried: false,
  });
  assert.equal(photo.length, 3);
  assert.equal(photo[0]?.id, "photo_meal");
  assert.equal(photo[1]?.id, "drink_water");

  const water = applyStarterQuest(regular, {
    id: "water_goal",
    title: "Дойди по воде",
    doneHint: "норма",
    done: true,
    carried: false,
  });
  assert.equal(water[1]?.done, true);
  assert.equal(water[0]?.id, "log_meal");
});

test("сигналы сливаются: увиденное не забывается", () => {
  const merged = mergeStarterSignals({ photo_meal: true }, { water_goal: true });
  assert.equal(merged.photo_meal, true);
  assert.equal(merged.water_goal, true);
  assert.equal(merged.move, false);
});
