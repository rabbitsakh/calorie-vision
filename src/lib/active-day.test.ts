import assert from "node:assert/strict";
import { test } from "node:test";
import {
  activeWeekStart,
  dayCountsForStreak,
  gymDatesForStreak,
  summarizeActiveStreak,
  type StreakGymSession,
} from "./active-day.ts";

const NOW = new Date("2026-01-20T18:00:00Z");

function gym(date: string, reps = 8, completed = true): StreakGymSession {
  return {
    date,
    startedAt: new Date(`${date}T10:00:00Z`),
    endedAt: new Date(`${date}T11:00:00Z`),
    exercises: [
      {
        sets: [
          {
            setType: "working",
            completed,
            reps,
            durationSec: 0,
            distanceKm: 0,
          },
        ],
      },
    ],
  };
}

test("день серии: еда или засчитанный зал", () => {
  assert.equal(dayCountsForStreak({ hasMeal: true, gymCounted: false }), true);
  assert.equal(dayCountsForStreak({ hasMeal: false, gymCounted: true }), true);
  assert.equal(dayCountsForStreak({ hasMeal: false, gymCounted: false }), false);
});

test("день только с залом и день только с едой", () => {
  const foodOnly = summarizeActiveStreak({
    mealDates: ["2026-01-13", "2026-01-14"],
    gymDates: [],
    frozenDates: [],
    today: "2026-01-14",
  });
  assert.equal(foodOnly.streak, 2);
  assert.equal(foodOnly.gymLoggedToday, false);

  const gymOnly = summarizeActiveStreak({
    mealDates: [],
    gymDates: ["2026-01-13", "2026-01-14"],
    frozenDates: [],
    today: "2026-01-14",
  });
  assert.equal(gymOnly.streak, 2);
  assert.equal(gymOnly.mealLoggedToday, false);
  assert.equal(gymOnly.loggedToday, true);
});

test("заморозка закрывает дырку и вместе с залом не режет серию", () => {
  const frozen = summarizeActiveStreak({
    mealDates: ["2026-01-12", "2026-01-14"],
    gymDates: [],
    frozenDates: ["2026-01-13"],
    today: "2026-01-14",
  });
  assert.equal(frozen.streak, 3);
  assert.equal(frozen.mealOnlyStreak, 3);

  const bridged = summarizeActiveStreak({
    mealDates: ["2026-01-12", "2026-01-14"],
    gymDates: ["2026-01-13"],
    frozenDates: [],
    today: "2026-01-14",
  });
  assert.equal(bridged.mealOnlyStreak, 1);
  assert.equal(bridged.streak, 3);
  assert.ok(bridged.streak >= bridged.mealOnlyStreak);
});

test("новое правило не уменьшает серию ни на одном наборе дней", () => {
  const meals = ["2026-01-10", "2026-01-12", "2026-01-14"];
  const gyms = ["2026-01-11", "2026-01-13", "2026-01-15"];
  const freezes = ["2026-01-09"];
  for (const today of ["2026-01-14", "2026-01-15", "2026-01-16"]) {
    for (const takeGym of [0, 1, 2, 3]) {
      const summary = summarizeActiveStreak({
        mealDates: meals,
        gymDates: gyms.slice(0, takeGym),
        frozenDates: freezes,
        today,
      });
      assert.ok(
        summary.streak >= summary.mealOnlyStreak,
        `${today} gym ${takeGym}: ${summary.streak} < ${summary.mealOnlyStreak}`,
      );
    }
  }
});

test("часовой пояс двигает границу недели, но не дату зала", () => {
  const sessions = [gym("2026-01-18")];
  assert.deepEqual(gymDatesForStreak(sessions, NOW), ["2026-01-18"]);
  const moscow = activeWeekStart("2026-01-18", "Europe/Moscow");
  const line = activeWeekStart("2026-01-18", "Pacific/Kiritimati");
  assert.equal(moscow, "2026-01-12");
  assert.notEqual(line, moscow);
  const there = summarizeActiveStreak({
    mealDates: [],
    gymDates: gymDatesForStreak(sessions, NOW),
    frozenDates: [],
    today: "2026-01-18",
  });
  const here = summarizeActiveStreak({
    mealDates: [],
    gymDates: ["2026-01-18"],
    frozenDates: [],
    today: "2026-01-18",
  });
  assert.equal(there.streak, here.streak);
});

function shift(date: string, days: number): string {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function range(start: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => shift(start, index));
}

test("пустой список паузы не меняет серию", () => {
  const input = {
    mealDates: ["2026-01-12", "2026-01-14"],
    gymDates: ["2026-01-13"],
    frozenDates: [],
    today: "2026-01-14",
  };
  assert.deepEqual(summarizeActiveStreak(input), summarizeActiveStreak({ ...input, pauseDates: [] }));
});

test("пауза вырезает дни: после трёх дней запись даёт 11, пропуск обнуляет, зал в паузе не считается", () => {
  const logged = range("2026-06-01", 10);
  const pause = range("2026-06-11", 3);
  const after = summarizeActiveStreak({
    mealDates: [...logged, "2026-06-14"],
    gymDates: ["2026-06-12"],
    frozenDates: [],
    today: "2026-06-14",
    pauseDates: pause,
  });
  assert.equal(after.streak, 11);
  assert.equal(after.mealDates.includes("2026-06-12"), false);
  assert.equal(after.gymDates.includes("2026-06-12"), false);
  assert.ok(after.streak >= after.mealOnlyStreak);

  const skipped = summarizeActiveStreak({
    mealDates: logged,
    gymDates: [],
    frozenDates: [],
    today: "2026-06-15",
    pauseDates: pause,
  });
  assert.equal(skipped.streak, 0);

  const held = summarizeActiveStreak({
    mealDates: logged,
    gymDates: [],
    frozenDates: [],
    today: "2026-06-14",
    pauseDates: pause,
  });
  assert.equal(held.streak, 10);
  assert.equal(held.loggedToday, false);
});

test("незасчитанная тренировка не даёт день серии", () => {
  assert.deepEqual(gymDatesForStreak([gym("2026-01-14", 8, false)], NOW), []);
  assert.deepEqual(gymDatesForStreak([gym("2026-01-14", 1, true)], NOW), []);
  const fresh = gym("2026-01-14");
  fresh.endedAt = NOW;
  assert.deepEqual(gymDatesForStreak([fresh], NOW), []);
});
