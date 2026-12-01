import assert from "node:assert/strict";
import test from "node:test";
import {
  initialOnboardingStep,
  isOnboardingDone,
  moveOnboarding,
  ONBOARDING_STORAGE_KEY,
} from "./onboarding-flow.ts";

function memory(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key: string) {
      return map.get(key) ?? null;
    },
  };
}

test("пройденный поток не открывается, пустой стартует с цели", () => {
  assert.equal(isOnboardingDone(null), true);
  assert.equal(isOnboardingDone(memory()), false);
  assert.equal(isOnboardingDone(memory({ [ONBOARDING_STORAGE_KEY]: "1" })), true);
  assert.equal(initialOnboardingStep(true, {}), null);
  assert.equal(initialOnboardingStep(false, {}), "goal");
});

test("частично заполненный профиль начинает с недостающего шага", () => {
  assert.equal(
    initialOnboardingStep(false, { goal: "LOSE" }),
    "params",
  );
  assert.equal(
    initialOnboardingStep(false, {
      goal: "LOSE",
      sex: "FEMALE",
      heightCm: 165,
      birthYear: 1990,
    }),
    "params",
  );
  assert.equal(
    initialOnboardingStep(false, {
      goal: "LOSE",
      sex: "FEMALE",
      heightCm: 165,
      birthYear: 1990,
      weightKg: 62,
    }),
    "action",
  );
});

test("дальше, назад и пропуск", () => {
  assert.deepEqual(moveOnboarding("goal", "next"), { step: "params", done: false });
  assert.deepEqual(moveOnboarding("params", "next"), { step: "action", done: false });
  assert.deepEqual(moveOnboarding("action", "next"), { step: null, done: true });
  assert.deepEqual(moveOnboarding("params", "back"), { step: "goal", done: false });
  assert.deepEqual(moveOnboarding("goal", "back"), { step: "goal", done: false });
  assert.deepEqual(moveOnboarding("action", "back"), { step: "params", done: false });
  assert.deepEqual(moveOnboarding("goal", "skip"), { step: null, done: true });
  assert.deepEqual(moveOnboarding("params", "skip"), { step: null, done: true });
  assert.deepEqual(moveOnboarding("action", "finish"), { step: null, done: true });
});
