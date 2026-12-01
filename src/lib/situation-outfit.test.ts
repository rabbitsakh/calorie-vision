import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { displayLookForEquipped, diaryEmptyFromCacheJson, isChefSituationHour, isNightSituationHour, isSituationWorkout, isWorkoutsPath, nextSituationClock, resolveSituationOutfit, type SituationOutfitInput } from "./situation-outfit.ts";

const ALL = ["pajama", "sport", "chef", "hero"] as const;

function input(patch: Partial<SituationOutfitInput> = {}): SituationOutfitInput {
  return {
    hour: 12,
    pathname: "/ration",
    diaryEmpty: false,
    workoutActive: false,
    owned: [...ALL],
    ...patch,
  };
}

describe("resolveSituationOutfit", () => {
  test("порядок правил: ночь, тренировка, пустой дневник", () => {
    assert.equal(resolveSituationOutfit(input({ hour: 23, pathname: "/workouts", diaryEmpty: true })), "pajama");
    assert.equal(
      resolveSituationOutfit(input({ hour: 23, pathname: "/workouts", diaryEmpty: true, owned: ["sport", "chef"] })),
      "sport",
    );
    assert.equal(
      resolveSituationOutfit(input({ hour: 12, pathname: "/workouts", diaryEmpty: true, owned: ["chef"] })),
      "chef",
    );
    assert.equal(
      resolveSituationOutfit(input({ hour: 12, pathname: "/workouts/1", diaryEmpty: true })),
      "sport",
    );
    assert.equal(resolveSituationOutfit(input({ hour: 12, diaryEmpty: true, workoutActive: true })), "sport");
    assert.equal(resolveSituationOutfit(input({ hour: 12, diaryEmpty: true })), "chef");
  });

  test("границы ночи: 21 нет, 22 и 4 есть, 5 нет", () => {
    for (const hour of [22, 23, 0, 1, 2, 3, 4]) {
      assert.equal(isNightSituationHour(hour), true, String(hour));
      assert.equal(resolveSituationOutfit(input({ hour, owned: ["pajama"] })), "pajama");
    }
    for (const hour of [21, 5, 11, 16]) {
      assert.equal(isNightSituationHour(hour), false, String(hour));
      assert.equal(resolveSituationOutfit(input({ hour, owned: ["pajama"] })), null);
    }
    assert.equal(isNightSituationHour(22.5), false);
    assert.equal(isNightSituationHour(-1), false);
    assert.equal(isNightSituationHour(24), false);
  });

  test("границы повара: 11 и 15 есть, 16 нет, без пустого дневника нет", () => {
    for (const hour of [11, 12, 13, 14, 15]) {
      assert.equal(isChefSituationHour(hour), true, String(hour));
      assert.equal(resolveSituationOutfit(input({ hour, diaryEmpty: true, owned: ["chef"] })), "chef");
    }
    for (const hour of [10, 16, 21]) {
      assert.equal(isChefSituationHour(hour), false, String(hour));
      assert.equal(resolveSituationOutfit(input({ hour, diaryEmpty: true, owned: ["chef"] })), null);
    }
    assert.equal(resolveSituationOutfit(input({ hour: 11, diaryEmpty: false, owned: ["chef"] })), null);
    assert.equal(resolveSituationOutfit(input({ hour: 15, diaryEmpty: true, owned: [] })), null);
  });

  test("нет полученного наряда — null, чужие id не считаются", () => {
    assert.equal(resolveSituationOutfit(input({ hour: 23, owned: [] })), null);
    assert.equal(resolveSituationOutfit(input({ hour: 23, owned: ["hero", "winter"] })), null);
    assert.equal(resolveSituationOutfit(input({ pathname: "/workouts", owned: ["chef"] })), null);
  });

  test("путь зала: вложенный да, похожий префикс нет", () => {
    assert.equal(isWorkoutsPath("/workouts"), true);
    assert.equal(isWorkoutsPath("/workouts/"), true);
    assert.equal(isWorkoutsPath("/workouts/abc"), true);
    assert.equal(isWorkoutsPath("/workouts?x=1"), true);
    assert.equal(isWorkoutsPath("/workouts-extra"), false);
    assert.equal(isWorkoutsPath("/ration"), false);
    assert.equal(isWorkoutsPath(""), false);
    assert.equal(isSituationWorkout({ clockStatus: "running" }), true);
    assert.equal(isSituationWorkout({ clockStatus: "paused" }), true);
    assert.equal(isSituationWorkout({ clockStatus: "idle" }), false);
    assert.equal(isSituationWorkout({ clockStatus: "finished" }), false);
    assert.equal(isSituationWorkout({ clockStatus: "running", endedAt: "2026-12-01T10:00:00Z" }), false);
  });

  test("обычный и ручной наряд перекрывают ситуацию, авто без неё остаётся null", () => {
    assert.equal(displayLookForEquipped("auto", "pajama"), "pajama");
    assert.equal(displayLookForEquipped("auto", null), null);
    assert.equal(displayLookForEquipped("default", "pajama"), "default");
    assert.equal(displayLookForEquipped("chef", "pajama"), "chef");
  });

  test("часы ситуации не меняют объект, если показ тот же", () => {
    const prev = { hour: 12, diaryEmpty: false, workoutActive: false };
    assert.equal(nextSituationClock(prev, { ...prev }), prev);
    const changed = nextSituationClock(prev, { hour: 23, diaryEmpty: false, workoutActive: false });
    assert.notEqual(changed, prev);
    assert.equal(changed.hour, 23);
  });

  test("пустой дневник только по кэшу сегодня, без кэша — не пустой", () => {
    const empty = JSON.stringify({ "2026-12-01": { date: "2026-12-01", today: "2026-12-01", meals: { entries: [] } } });
    const full = JSON.stringify({
      "2026-12-01": { meals: { entries: [{ id: "m1" }] } },
    });
    assert.equal(diaryEmptyFromCacheJson(empty, "2026-12-01"), true);
    assert.equal(diaryEmptyFromCacheJson(full, "2026-12-01"), false);
    assert.equal(diaryEmptyFromCacheJson(null, "2026-12-01"), false);
    assert.equal(diaryEmptyFromCacheJson(empty, "2026-12-02"), false);
    assert.equal(diaryEmptyFromCacheJson("{", "2026-12-01"), false);
    assert.equal(diaryEmptyFromCacheJson(JSON.stringify({ "2026-12-01": { meals: {} } }), "2026-12-01"), false);
    const nested = JSON.stringify({
      other: { date: "2026-12-01", today: "2026-12-01", meals: { entries: [] } },
    });
    assert.equal(diaryEmptyFromCacheJson(nested, "2026-12-01"), true);
  });
});
