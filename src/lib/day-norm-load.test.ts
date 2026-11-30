import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { resolveDayNorm } from "./day-norm.ts";
import { recommendWaterMl } from "./water-target.ts";
import { weightEntryOrderNewestFirst } from "./weight-entries.ts";

process.env.DATABASE_URL ||= "mysql://calorie:password@127.0.0.1:3306/calorie_vision";
process.env.FUNNEL_ANALYTICS = "off";

const USER_ID = "user-1";
const DATE = "2026-11-02";

type UserRow = {
  id: string;
  goal: string | null;
  goalPace: string | null;
  sex: string | null;
  heightCm: number | null;
  birthYear: number | null;
  activityLevel: string | null;
  fiberTargetG: number | null;
  sugarTargetG: number | null;
  waterTargetMl: number | null;
};

type WeightRow = {
  id: string;
  userId: string;
  date: string;
  weightKg: number;
  measuredAt: Date;
};

type SessionRow = {
  id: string;
  userId: string;
  date: string;
  note: string | null;
  progressRate: number;
  startedAt: Date | null;
  endedAt: Date | null;
  pausedAt: Date | null;
  pausedMs: number;
  endedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
  muscles: Array<{ groupKey: string }>;
  exercises: Array<{
    id: string;
    name: string;
    kind: string;
    muscleGroup: string | null;
    sortOrder: number;
    sets: Array<{
      id: string;
      weightKg: number | null;
      reps: number | null;
      setType: string;
      completed: boolean;
      sortOrder: number;
      createdAt: Date;
    }>;
  }>;
};

const state: {
  user: UserRow | null;
  weights: WeightRow[];
  sessions: SessionRow[];
  weightQueries: unknown[];
  sessionQuery: unknown;
} = {
  user: null,
  weights: [],
  sessions: [],
  weightQueries: [],
  sessionQuery: null,
};

function profile(overrides: Partial<UserRow> = {}): UserRow {
  return {
    id: USER_ID,
    goal: "LOSE",
    goalPace: "HEALTHY",
    sex: "FEMALE",
    heightCm: 168,
    birthYear: 1990,
    activityLevel: "LIGHT",
    fiberTargetG: 30,
    sugarTargetG: 25,
    waterTargetMl: null,
    ...overrides,
  };
}

function strengthSession(date: string, userId = USER_ID): SessionRow {
  const start = new Date(`${date}T07:00:00.000Z`);
  const end = new Date(`${date}T08:00:00.000Z`);
  return {
    id: `session-${date}`,
    userId,
    date,
    note: null,
    progressRate: 0.05,
    startedAt: start,
    endedAt: end,
    pausedAt: null,
    pausedMs: 0,
    endedBy: "user",
    createdAt: start,
    updatedAt: end,
    muscles: [{ groupKey: "chest" }],
    exercises: [
      {
        id: "ex-1",
        name: "Жим лёжа",
        kind: "strength",
        muscleGroup: "chest",
        sortOrder: 0,
        sets: [
          {
            id: "set-1",
            weightKg: 40,
            reps: 8,
            setType: "working",
            completed: true,
            sortOrder: 0,
            createdAt: new Date(`${date}T07:10:00.000Z`),
          },
        ],
      },
    ],
  };
}

function emptySession(date: string): SessionRow {
  const stamp = new Date(`${date}T07:00:00.000Z`);
  return {
    ...strengthSession(date),
    id: `empty-${date}`,
    startedAt: null,
    endedAt: null,
    muscles: [],
    exercises: [],
    createdAt: stamp,
    updatedAt: stamp,
  };
}

let loadDayNorm: (userId: string, date: string) => Promise<{
  target: { calories: number; protein: number; waterMl: number; fiber: number; sugar: number };
  training: { trainingDay: boolean } | null;
  manual: boolean;
} | null>;
let loadDisplayedWaterTargetMl: (userId: string, date: string) => Promise<number>;
let disconnect: () => Promise<void> = async () => {};

before(async () => {
  const { prisma } = await import("./prisma.ts");
  disconnect = () => prisma.$disconnect();

  prisma.user.findUnique = (async (args: { where?: { id?: string } }) => {
    if (args?.where?.id !== state.user?.id) return null;
    return state.user;
  }) as typeof prisma.user.findUnique;

  prisma.weightEntry.findFirst = (async (args: {
    where?: { userId?: string; date?: { lte?: string } };
    orderBy?: unknown;
  }) => {
    state.weightQueries.push(args);
    let rows = state.weights.filter((row) => row.userId === args?.where?.userId);
    const lte = args?.where?.date?.lte;
    if (lte) rows = rows.filter((row) => row.date <= lte);
    rows.sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      if (a.measuredAt.getTime() !== b.measuredAt.getTime()) {
        return b.measuredAt.getTime() - a.measuredAt.getTime();
      }
      return a.id < b.id ? 1 : -1;
    });
    return rows[0] ?? null;
  }) as typeof prisma.weightEntry.findFirst;

  prisma.workoutSession.findMany = (async (args: { where?: { userId?: string; date?: string } }) => {
    state.sessionQuery = args;
    return state.sessions.filter(
      (row) => row.userId === args?.where?.userId && row.date === args?.where?.date,
    );
  }) as typeof prisma.workoutSession.findMany;

  const mod = await import("./day-norm-load.ts");
  loadDayNorm = mod.loadDayNorm;
  loadDisplayedWaterTargetMl = mod.loadDisplayedWaterTargetMl;
});

after(async () => {
  await disconnect();
});

function reset(): void {
  state.user = profile();
  state.weights = [
    {
      id: "w-old",
      userId: USER_ID,
      date: "2026-11-01",
      weightKg: 60,
      measuredAt: new Date("2026-11-01T06:00:00.000Z"),
    },
    {
      id: "w-day",
      userId: USER_ID,
      date: DATE,
      weightKg: 62.5,
      measuredAt: new Date("2026-11-02T06:00:00.000Z"),
    },
    {
      id: "w-later",
      userId: USER_ID,
      date: "2026-11-05",
      weightKg: 80,
      measuredAt: new Date("2026-11-05T06:00:00.000Z"),
    },
  ];
  state.sessions = [];
  state.weightQueries = [];
  state.sessionQuery = null;
}

function expectedRest(weightKg: number, waterTargetMl: number | null = null) {
  return resolveDayNorm({
    weightKg,
    goal: "LOSE",
    pace: "HEALTHY",
    sex: "FEMALE",
    heightCm: 168,
    birthYear: 1990,
    activity: "LIGHT",
    burnKcal: 0,
    trainingDay: false,
    burnApproximate: false,
    sessionCount: 0,
    fiberTargetG: 30,
    sugarTargetG: 25,
    waterTargetMl,
  });
}

test("норма дня берёт вес на дату, а не более позднюю запись", async () => {
  reset();
  const norm = await loadDayNorm(USER_ID, DATE);
  const expected = expectedRest(62.5);
  assert.ok(norm);
  assert.equal(norm.manual, false);
  assert.equal(norm.training, null);
  assert.deepEqual(norm.target, expected.target);
  assert.notEqual(norm.target.calories, expectedRest(80).target.calories);
  assert.equal(await loadDisplayedWaterTargetMl(USER_ID, DATE), norm.target.waterMl);
  assert.deepEqual(state.sessionQuery, { where: { userId: USER_ID, date: DATE }, include: { muscles: true, exercises: { include: { sets: true } } } });
  assert.ok(state.weightQueries.length >= 2);
  for (const query of state.weightQueries) {
    assert.deepEqual((query as { orderBy?: unknown }).orderBy, weightEntryOrderNewestFirst);
  }
});

test("заметная тренировка поднимает белок и воду, пустая сессия — нет", async () => {
  reset();
  state.sessions = [strengthSession("2026-11-01"), strengthSession(DATE)];
  const trained = await loadDayNorm(USER_ID, DATE);
  const rest = expectedRest(62.5);
  assert.ok(trained?.training?.trainingDay);
  assert.ok(trained.target.protein > rest.target.protein);
  assert.equal(trained.target.waterMl, rest.target.waterMl + 500);
  assert.ok(trained.target.calories >= rest.target.calories);
  assert.equal(trained.target.fiber, 30);
  assert.equal(trained.target.sugar, 25);

  state.sessions = [emptySession(DATE)];
  const quiet = await loadDayNorm(USER_ID, DATE);
  assert.equal(quiet?.training, null);
  assert.deepEqual(quiet?.target, rest.target);
});

test("ручная вода не пересчитывается ни в день отдыха, ни в день тренировки", async () => {
  reset();
  state.user = profile({ waterTargetMl: 1750 });
  const rest = await loadDayNorm(USER_ID, DATE);
  assert.equal(rest?.target.waterMl, 1750);
  assert.equal(await loadDisplayedWaterTargetMl(USER_ID, DATE), 1750);

  state.sessions = [strengthSession(DATE)];
  const trained = await loadDayNorm(USER_ID, DATE);
  assert.equal(trained?.training?.trainingDay, true);
  assert.equal(trained?.target.waterMl, 1750);
  assert.equal(await loadDisplayedWaterTargetMl(USER_ID, DATE), 1750);
});

test("слишком маленькая ручная вода не запирает расчёт", async () => {
  reset();
  state.user = profile({ waterTargetMl: 100 });
  const norm = await loadDayNorm(USER_ID, DATE);
  assert.equal(norm?.target.waterMl, expectedRest(62.5, 100).target.waterMl);
  assert.notEqual(norm?.target.waterMl, 100);
});

test("без цели, без человека или без веса нормы нет, вода остаётся запасной", async () => {
  reset();
  state.user = profile({ goal: "BULK" });
  state.weights = state.weights.filter((row) => row.id === "w-day");
  assert.equal(await loadDayNorm(USER_ID, DATE), null);
  assert.equal(
    await loadDisplayedWaterTargetMl(USER_ID, DATE),
    recommendWaterMl(62.5, "FEMALE", false, 168),
  );

  state.user = null;
  state.weights = [];
  assert.equal(await loadDayNorm(USER_ID, DATE), null);
  assert.equal(await loadDisplayedWaterTargetMl(USER_ID, DATE), 2000);

  state.user = profile({ waterTargetMl: 2300 });
  assert.equal(await loadDayNorm(USER_ID, DATE), null);
  assert.equal(await loadDisplayedWaterTargetMl(USER_ID, DATE), 2300);
});

test("битые поля профиля не роняют расчёт и не подменяют ручные цели", async () => {
  reset();
  state.user = profile({
    goalPace: "СПРИНТ",
    sex: "?",
    activityLevel: "NOPE",
    fiberTargetG: null,
    sugarTargetG: null,
  });
  const norm = await loadDayNorm(USER_ID, DATE);
  const expected = resolveDayNorm({
    weightKg: 62.5,
    goal: "LOSE",
    pace: null,
    sex: null,
    heightCm: 168,
    birthYear: 1990,
    activity: null,
    burnKcal: 0,
    trainingDay: false,
    burnApproximate: false,
    sessionCount: 0,
    fiberTargetG: null,
    sugarTargetG: null,
    waterTargetMl: null,
  });
  assert.deepEqual(norm?.target, expected.target);
});
