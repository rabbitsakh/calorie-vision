import assert from "node:assert/strict";
import test from "node:test";
import {
  pushMealActionType,
  pushWaterRequestId,
  reminderActions,
  reminderWaterMl,
} from "./reminder-actions.ts";

test("вода — первый пресет или 250 мл", () => {
  assert.deepEqual(reminderActions({ kind: "water_midday" }), [{ action: "add_water", title: "+250 мл" }]);
  assert.deepEqual(reminderActions({ kind: "water_evening", waterPresetMl: 600 }), [
    { action: "add_water", title: "+600 мл" },
  ]);
  assert.equal(reminderWaterMl(10), 250);
  assert.equal(reminderWaterMl(350), 350);
});

test("приём пищи: «Как вчера» только если вчера он был", () => {
  assert.deepEqual(reminderActions({ kind: "lunch", yesterdayHasMeal: false }), [
    { action: "log", title: "Записать" },
  ]);
  assert.deepEqual(reminderActions({ kind: "dinner", yesterdayHasMeal: true }), [
    { action: "like_yesterday", title: "Как вчера" },
    { action: "log", title: "Записать" },
  ]);
  assert.deepEqual(reminderActions({ kind: "breakfast", yesterdayHasMeal: true }).map((a) => a.action), [
    "like_yesterday",
    "log",
  ]);
});

test("«Закрыть день» наследует действия выбранного текста", () => {
  assert.deepEqual(
    reminderActions({ kind: "close_day", sourceKind: "water_evening", waterPresetMl: 250 }),
    [{ action: "add_water", title: "+250 мл" }],
  );
  assert.deepEqual(reminderActions({ kind: "close_day", sourceKind: "streak" }), []);
  assert.equal(pushMealActionType(reminderActions({ kind: "lunch", yesterdayHasMeal: true })), "cv-meal-yesterday");
  assert.equal(pushMealActionType(reminderActions({ kind: "water_midday" })), "cv-water");
  assert.equal(pushWaterRequestId("2026-12-01", 250), "push-water-2026-12-01-250");
});
