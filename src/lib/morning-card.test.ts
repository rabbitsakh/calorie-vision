import assert from "node:assert/strict";
import { test } from "node:test";
import { morningCardState, parseMorningDone } from "./morning-card.ts";

const open = {
  hour: 8,
  dismissed: false,
  urgent: false,
  weightLogged: false,
  waterDone: false,
  workoutPlanned: true,
  workoutDone: false,
};

test("утро до 11 показывает вес, воду и план", () => {
  const state = morningCardState(open);
  assert.equal(state.show, true);
  assert.equal(state.weight, true);
  assert.equal(state.water, true);
  assert.equal(state.workout, true);
});

test("с 11:00, после полуночи, после крестика и при срочном баннере карточки нет", () => {
  assert.equal(morningCardState({ ...open, hour: 11 }).show, false);
  assert.equal(morningCardState({ ...open, hour: 0 }).show, false);
  assert.equal(morningCardState({ ...open, hour: 4 }).show, false);
  assert.equal(morningCardState({ ...open, hour: 5 }).show, true);
  assert.equal(morningCardState({ ...open, hour: 10 }).show, true);
  assert.equal(morningCardState({ ...open, dismissed: true }).show, false);
  assert.equal(morningCardState({ ...open, urgent: true }).show, false);
});

test("карточка скрывается, когда делать больше нечего", () => {
  const done = morningCardState({
    ...open,
    weightLogged: true,
    waterDone: true,
    workoutDone: true,
  });
  assert.equal(done.show, false);
  const noPlan = morningCardState({
    ...open,
    weightLogged: true,
    waterDone: true,
    workoutPlanned: false,
  });
  assert.equal(noPlan.show, false);
  const waterLeft = morningCardState({ ...open, weightLogged: true, workoutPlanned: false });
  assert.deepEqual(waterLeft, { show: true, weight: false, water: true, workout: false });
});

test("отметки воды и тренировки живут только этот день", () => {
  assert.deepEqual(parseMorningDone({ date: "2026-12-01", water: true, workout: false }, "2026-12-01"), {
    date: "2026-12-01",
    water: true,
    workout: false,
  });
  assert.deepEqual(parseMorningDone({ date: "2026-11-30", water: true, workout: true }, "2026-12-01"), {
    date: "2026-12-01",
    water: false,
    workout: false,
  });
});
