import assert from "node:assert/strict";
import test from "node:test";
import {
  STREAK_SAVED_COPY,
  STREAK_SHIELD_READY,
  STREAK_SHIELD_USED,
  shouldShowStreakSaved,
  streakSavedEvent,
  streakShieldCopy,
} from "./streak-shield.ts";

test("щит: запас есть или уже использован", () => {
  assert.equal(streakShieldCopy(true), STREAK_SHIELD_READY);
  assert.equal(streakShieldCopy(false), STREAK_SHIELD_USED);
  assert.equal(streakShieldCopy(undefined), STREAK_SHIELD_USED);
});

test("тихое событие только если вчерашняя заморозка держит серию", () => {
  const saved = streakSavedEvent({
    today: "2026-12-03",
    frozenDates: ["2026-12-02"],
    streak: 4,
  });
  assert.deepEqual(saved, { date: "2026-12-02", text: STREAK_SAVED_COPY });
  assert.equal(
    streakSavedEvent({ today: "2026-12-03", frozenDates: ["2026-12-01"], streak: 4 }),
    null,
  );
  assert.equal(
    streakSavedEvent({ today: "2026-12-03", frozenDates: ["2026-12-02"], streak: 0 }),
    null,
  );
  assert.equal(shouldShowStreakSaved(null, "2026-12-02"), true);
  assert.equal(shouldShowStreakSaved("2026-12-02", "2026-12-02"), false);
  assert.equal(shouldShowStreakSaved("2026-12-01", "2026-12-02"), true);
});
