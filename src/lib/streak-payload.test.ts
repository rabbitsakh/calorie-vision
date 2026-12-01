import assert from "node:assert/strict";
import { after, before, test } from "node:test";

process.env.DATABASE_URL ||= "mysql://calorie:password@127.0.0.1:3306/calorie_vision";
process.env.FUNNEL_ANALYTICS = "off";

type Payload = {
  streak: number;
  longestStreak: number;
  nextMilestone: number | null;
  daysUntilNext: number | null;
  last14: Array<{ date: string; logged: boolean; frozen: boolean }>;
  daysLoggedTotal: number;
  loggedToday: boolean;
  streakAtRisk: boolean;
  streakBeforeToday: number;
  freezeAvailable: boolean;
  canFreezeYesterday: boolean;
  frozenDates: string[];
  weekStart: string;
  daysLoggedThisWeek: number;
  daysInWeekSoFar: number;
  weekNudge: string | null;
};

const state: {
  timezone: string | null;
  userMissing: boolean;
  meals: string[];
  freezes: string[];
  gym: string[];
  freezeThisWeek: boolean;
  uiPrefsJson: unknown;
  mealQuery: unknown;
  freezeQuery: unknown;
  freezeWeekQuery: unknown;
} = {
  timezone: "Europe/Moscow",
  userMissing: false,
  meals: [],
  freezes: [],
  gym: [],
  freezeThisWeek: false,
  uiPrefsJson: null,
  mealQuery: null,
  freezeQuery: null,
  freezeWeekQuery: null,
};

let buildStreakPayload: (userId: string, today: string) => Promise<Payload>;
let disconnect: () => Promise<void> = async () => {};

function shift(date: string, days: number): string {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function datesEnding(today: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => shift(today, -(count - 1 - index)));
}

before(async () => {
  const { prisma } = await import("./prisma.ts");
  disconnect = () => prisma.$disconnect();
  prisma.user.findUnique = (async () => {
    if (state.userMissing) return null;
    return { timezone: state.timezone, uiPrefsJson: state.uiPrefsJson };
  }) as typeof prisma.user.findUnique;
  prisma.mealEntry.findMany = (async (args: unknown) => {
    state.mealQuery = args;
    return state.meals.map((date) => ({ date }));
  }) as typeof prisma.mealEntry.findMany;
  prisma.streakFreeze.findMany = (async (args: unknown) => {
    state.freezeQuery = args;
    return state.freezes.map((date) => ({ date }));
  }) as typeof prisma.streakFreeze.findMany;
  prisma.streakFreeze.findFirst = (async (args: unknown) => {
    state.freezeWeekQuery = args;
    return state.freezeThisWeek ? { id: "freeze-week" } : null;
  }) as typeof prisma.streakFreeze.findFirst;
  prisma.workoutSession.findMany = (async () => {
    return state.gym.map((date) => ({
      date,
      startedAt: new Date(`${date}T08:00:00Z`),
      endedAt: new Date(`${date}T09:00:00Z`),
      exercises: [
        {
          sets: [
            {
              setType: "working",
              completed: true,
              reps: 8,
              durationSec: 0,
              distanceKm: 0,
            },
          ],
        },
      ],
    }));
  }) as typeof prisma.workoutSession.findMany;
  buildStreakPayload = (await import("./streak-payload.ts")).buildStreakPayload as (
    userId: string,
    today: string,
  ) => Promise<Payload>;
});

after(async () => {
  await disconnect();
});

function reset(): void {
  state.timezone = "Europe/Moscow";
  state.userMissing = false;
  state.meals = [];
  state.freezes = [];
  state.gym = [];
  state.freezeThisWeek = false;
  state.uiPrefsJson = null;
  state.mealQuery = null;
  state.freezeQuery = null;
  state.freezeWeekQuery = null;
}

test("пустой дневник: серия ноль, риск нет, неделя со среды без подсказки", async () => {
  reset();
  const payload = await buildStreakPayload("user-1", "2026-01-14");
  assert.equal(payload.streak, 0);
  assert.equal(payload.longestStreak, 0);
  assert.equal(payload.nextMilestone, 3);
  assert.equal(payload.daysUntilNext, 3);
  assert.equal(payload.loggedToday, false);
  assert.equal(payload.streakAtRisk, false);
  assert.equal(payload.freezeAvailable, true);
  assert.equal(payload.canFreezeYesterday, false);
  assert.equal(payload.daysLoggedTotal, 0);
  assert.equal(payload.weekStart, "2026-01-12");
  assert.equal(payload.daysLoggedThisWeek, 0);
  assert.equal(payload.daysInWeekSoFar, 3);
  assert.equal(payload.weekNudge, null);
  assert.equal(payload.last14.length, 14);
  assert.equal(payload.last14[0]?.date, "2026-01-01");
  assert.equal(payload.last14[13]?.date, "2026-01-14");
  assert.equal(payload.last14.every((day) => !day.logged && !day.frozen), true);
  assert.deepEqual(state.mealQuery, {
    where: { userId: "user-1" },
    select: { date: true },
    distinct: ["date"],
    orderBy: { date: "desc" },
  });
  assert.deepEqual(state.freezeQuery, {
    where: { userId: "user-1" },
    select: { date: true },
  });
  assert.deepEqual(state.freezeWeekQuery, {
    where: { userId: "user-1", weekStart: "2026-01-12" },
  });
});

test("серия копится по дням с едой, заморозка закрывает дырку и не считается записью", async () => {
  reset();
  state.meals = ["2026-01-12", "2026-01-14"];
  state.freezes = ["2026-01-13"];
  const payload = await buildStreakPayload("user-1", "2026-01-14");
  assert.equal(payload.streak, 3);
  assert.equal(payload.longestStreak, 3);
  assert.equal(payload.nextMilestone, 7);
  assert.equal(payload.daysUntilNext, 4);
  assert.equal(payload.loggedToday, true);
  assert.equal(payload.streakAtRisk, false);
  assert.equal(payload.daysLoggedTotal, 2);
  assert.deepEqual(payload.frozenDates, ["2026-01-13"]);
  const frozen = payload.last14.find((day) => day.date === "2026-01-13");
  assert.deepEqual(frozen, { date: "2026-01-13", logged: false, frozen: true });
  const logged = payload.last14.find((day) => day.date === "2026-01-14");
  assert.equal(logged?.logged, true);
  assert.equal(logged?.frozen, false);
});

test("сегодня без записи серия под риском, вчерашнюю дырку можно заморозить один раз за неделю", async () => {
  reset();
  state.meals = ["2026-01-12", "2026-01-13"];
  let payload = await buildStreakPayload("user-1", "2026-01-14");
  assert.equal(payload.loggedToday, false);
  assert.equal(payload.streakBeforeToday, 2);
  assert.equal(payload.streak, 2);
  assert.equal(payload.streakAtRisk, true);
  assert.equal(payload.canFreezeYesterday, false);

  state.meals = ["2026-01-12"];
  payload = await buildStreakPayload("user-1", "2026-01-14");
  assert.equal(payload.streak, 0);
  assert.equal(payload.streakAtRisk, false);
  assert.equal(payload.canFreezeYesterday, true);
  assert.equal(payload.freezeAvailable, true);

  state.meals = ["2026-01-12", "2026-01-14"];
  payload = await buildStreakPayload("user-1", "2026-01-14");
  assert.equal(payload.streak, 1);
  assert.equal(payload.canFreezeYesterday, true);

  state.freezeThisWeek = true;
  payload = await buildStreakPayload("user-1", "2026-01-14");
  assert.equal(payload.freezeAvailable, false);
  assert.equal(payload.canFreezeYesterday, false);
});

test("вехи 7, 100 и 365 и самая длинная серия не короче текущей", async () => {
  reset();
  state.meals = datesEnding("2026-01-14", 7);
  let payload = await buildStreakPayload("user-1", "2026-01-14");
  assert.equal(payload.streak, 7);
  assert.equal(payload.nextMilestone, 14);
  assert.equal(payload.daysUntilNext, 7);

  state.meals = datesEnding("2026-01-14", 100);
  payload = await buildStreakPayload("user-1", "2026-01-14");
  assert.equal(payload.streak, 100);
  assert.equal(payload.nextMilestone, 200);
  assert.equal(payload.daysUntilNext, 100);

  state.meals = datesEnding("2026-01-14", 365);
  payload = await buildStreakPayload("user-1", "2026-01-14");
  assert.equal(payload.streak, 365);
  assert.equal(payload.nextMilestone, null);
  assert.equal(payload.daysUntilNext, null);

  state.meals = [...datesEnding("2025-12-01", 10), "2026-01-14"];
  payload = await buildStreakPayload("user-1", "2026-01-14");
  assert.equal(payload.streak, 1);
  assert.equal(payload.longestStreak, 10);
  assert.equal(payload.daysLoggedTotal, 11);
});

test("подсказка недели считает только дни с едой и не путает полную неделю с дыркой", async () => {
  reset();
  state.meals = ["2026-01-12", "2026-01-13", "2026-01-14"];
  let payload = await buildStreakPayload("user-1", "2026-01-14");
  assert.equal(payload.daysLoggedThisWeek, 3);
  assert.equal(payload.daysInWeekSoFar, 3);
  assert.equal(payload.weekNudge, "3 из 3 — вы ведёте дневник каждый день на этой неделе!");

  state.meals = ["2026-01-12", "2026-01-13", "2026-01-14"];
  payload = await buildStreakPayload("user-1", "2026-01-16");
  assert.equal(payload.daysInWeekSoFar, 5);
  assert.equal(payload.weekNudge, "3 из 5 дней на этой неделе — добейте до 5.");

  state.meals = ["2026-01-13", "2026-01-14"];
  state.freezes = ["2026-01-12"];
  payload = await buildStreakPayload("user-1", "2026-01-15");
  assert.equal(payload.daysLoggedThisWeek, 2);
  assert.equal(payload.daysInWeekSoFar, 4);
  assert.equal(payload.weekNudge, "2 из 4 дней с записями — каждый день считается.");

  state.freezes = [];
  state.meals = datesEnding("2026-01-18", 7).filter((date) => date !== "2026-01-15");
  payload = await buildStreakPayload("user-1", "2026-01-18");
  assert.equal(payload.daysLoggedThisWeek, 6);
  assert.equal(payload.weekNudge, "6 из 7 — отличная регулярность, ещё немного до полной недели.");
});

test("день только с залом продлевает серию и не короче серии по еде", async () => {
  reset();
  state.gym = ["2026-01-13", "2026-01-14"];
  let payload = await buildStreakPayload("user-1", "2026-01-14");
  assert.equal(payload.streak, 2);
  assert.equal(payload.loggedToday, true);
  assert.equal(payload.daysLoggedTotal, 2);
  const gymDay = payload.last14.find((day) => day.date === "2026-01-13");
  assert.equal(gymDay?.logged, true);

  state.meals = ["2026-01-12", "2026-01-14"];
  state.gym = ["2026-01-13"];
  payload = await buildStreakPayload("user-1", "2026-01-14");
  assert.equal(payload.streak, 3);
  assert.ok(payload.streak >= 1);
});

test("пауза не растит серию, не считает день и не предлагает заморозку", async () => {
  reset();
  const meals = Array.from({ length: 10 }, (_, index) => shift("2026-06-01", index));
  state.meals = [...meals, "2026-06-14"];
  state.gym = ["2026-06-12"];
  state.uiPrefsJson = {
    theme: "dark",
    streakPauses: [{ start: "2026-06-11", end: "2026-06-13", reason: "vacation", createdAt: "2026-06-11T00:00:00.000Z" }],
  };
  let payload = await buildStreakPayload("user-1", "2026-06-14");
  assert.equal(payload.streak, 11);
  assert.equal(payload.daysLoggedTotal, 11);
  assert.equal(payload.canFreezeYesterday, false);

  state.meals = meals;
  payload = await buildStreakPayload("user-1", "2026-06-12");
  assert.equal(payload.streak, 10);
  assert.equal(payload.streakAtRisk, false);
  assert.equal(payload.canFreezeYesterday, false);
  const paused = payload as Payload & { pause: { active: boolean; label: string } | null };
  assert.equal(paused.pause?.active, true);
  assert.match(paused.pause?.label ?? "", /серия на паузе: 10/);

  payload = await buildStreakPayload("user-1", "2026-06-15");
  assert.equal(payload.streak, 0);
});

test("часовой пояс не переписывает дату зала", async () => {
  reset();
  state.timezone = "Pacific/Kiritimati";
  state.gym = ["2026-01-18"];
  const payload = await buildStreakPayload("user-1", "2026-01-18");
  assert.equal(payload.streak, 1);
  assert.equal(payload.loggedToday, true);
  assert.notEqual(payload.weekStart, "2026-01-12");
});

test("без профиля неделя считается по UTC и серия не падает", async () => {
  reset();
  state.userMissing = true;
  state.meals = ["2026-01-14"];
  const payload = await buildStreakPayload("user-1", "2026-01-14");
  assert.equal(payload.streak, 1);
  assert.equal(payload.weekStart, "2026-01-12");
  assert.equal(payload.loggedToday, true);
});
