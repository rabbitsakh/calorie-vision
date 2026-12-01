import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, test } from "node:test";
import { ASSISTANT_APPLY_QUEUE_KEY, listAssistantApplyQueue } from "./assistant-apply-queue.ts";
import { DIARY_NOTE_DRAFT_QUEUE_KEY, listDiaryNoteDrafts } from "./diary-note-draft-queue.ts";
import {
  MEAL_DRAFT_QUEUE_KEY,
  enqueueFailedDelete,
  enqueueFailedPatch,
  listMealDrafts,
} from "./meal-draft-queue.ts";
import { flushOutbox } from "./outbox/flush.ts";
import { readAllOutbox } from "./outbox/snapshot.ts";
import { isOpBlocked, syncStatusFromOps, syncStatusLabel } from "./outbox/status.ts";
import {
  OUTBOX_STORAGE_KEY,
  loadOps,
  setOutboxClockForTests,
  type OutboxOp,
} from "./outbox/store.ts";
import { REWARDS_DRAFT_QUEUE_KEY, listRewardsDrafts } from "./rewards-draft-queue.ts";
import { SHOPPING_SYNC_DIRTY_KEY, isShoppingSyncDirty } from "./shopping-sync-draft.ts";
import { WATER_DRAFT_QUEUE_KEY, enqueueWaterDraft, listWaterDrafts } from "./water-draft-queue.ts";
import { WEIGHT_DRAFT_QUEUE_KEY, listWeightDrafts } from "./weight-draft-queue.ts";
import {
  WORKOUT_EXERCISE_DRAFT_QUEUE_KEY,
  listWorkoutExerciseDrafts,
} from "./workout-exercise-draft-queue.ts";
import {
  WORKOUT_LOCAL_SESSION_KEY,
  addLocalWorkoutExercise,
  createLocalWorkoutSession,
  listLocalWorkoutSessions,
} from "./workout-local-session.ts";
import {
  WORKOUT_FINISH_DRAFT_QUEUE_KEY,
  WORKOUT_SET_DRAFT_QUEUE_KEY,
  enqueueWorkoutSetDraft,
  listWorkoutFinishDrafts,
  listWorkoutSetDrafts,
} from "./workout-set-draft-queue.ts";

function mockStorage() {
  const map = new Map<string, string>();
  const storage = {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
  Object.defineProperty(globalThis, "window", {
    value: { dispatchEvent() { return true; }, localStorage: storage },
    configurable: true,
  });
  Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });
  map.clear();
  return map;
}

afterEach(() => {
  setOutboxClockForTests(null);
});

test("миграция каждого типа старой очереди ничего не теряет", () => {
  const map = mockStorage();
  map.set(
    MEAL_DRAFT_QUEUE_KEY,
    JSON.stringify([
      {
        id: "meal-1",
        kind: "failed-save",
        createdAt: "2026-08-01T00:00:00.000Z",
        selectedDate: "2026-08-01",
        body: { date: "2026-08-01", dishName: "Каша", calories: 100, clientRequestId: "meal-key-01" },
      },
    ]),
  );
  map.set(
    WATER_DRAFT_QUEUE_KEY,
    JSON.stringify([
      {
        id: "water-1",
        kind: "failed-water",
        createdAt: "2026-08-01T00:00:00.000Z",
        selectedDate: "2026-08-01",
        ml: 250,
        clientRequestId: "water-key-01",
      },
    ]),
  );
  map.set(
    WEIGHT_DRAFT_QUEUE_KEY,
    JSON.stringify([
      {
        id: "weight-1",
        kind: "failed-weight",
        createdAt: "2026-08-01T00:00:00.000Z",
        date: "2026-08-01",
        weightKg: 70,
        measuredAt: "2026-08-01T08:00:00.000Z",
        note: null,
        clientRequestId: "weight-key-1",
      },
    ]),
  );
  map.set(
    DIARY_NOTE_DRAFT_QUEUE_KEY,
    JSON.stringify([
      {
        id: "note-1",
        kind: "failed-diary-note",
        createdAt: "2026-08-01T00:00:00.000Z",
        date: "2026-08-01",
        note: "тихо",
        mood: 4,
      },
    ]),
  );
  map.set(
    REWARDS_DRAFT_QUEUE_KEY,
    JSON.stringify([
      {
        id: "reward-1",
        kind: "mark",
        createdAt: "2026-08-01T00:00:00.000Z",
        body: { source: "leaf", date: "2026-08-01" },
      },
    ]),
  );
  map.set(SHOPPING_SYNC_DIRTY_KEY, "1");
  map.set(
    WORKOUT_SET_DRAFT_QUEUE_KEY,
    JSON.stringify([
      {
        id: "set-1",
        kind: "failed-workout-set",
        createdAt: "2026-08-01T00:00:00.000Z",
        sessionId: "srv-session",
        exerciseId: "srv-ex",
        body: { weightKg: 40, reps: 8, clientRequestId: "set-key-0001" },
      },
    ]),
  );
  map.set(
    WORKOUT_FINISH_DRAFT_QUEUE_KEY,
    JSON.stringify([
      {
        id: "finish-1",
        kind: "failed-workout-finish",
        createdAt: "2026-08-01T00:00:00.000Z",
        sessionId: "srv-session",
      },
    ]),
  );
  map.set(
    WORKOUT_EXERCISE_DRAFT_QUEUE_KEY,
    JSON.stringify([
      {
        id: "local-ex-migrate",
        kind: "failed-workout-exercise",
        createdAt: "2026-08-01T00:00:00.000Z",
        sessionId: "srv-session",
        name: "Жим",
        exerciseKind: "strength",
        clientRequestId: "ex-key-00001",
      },
    ]),
  );
  map.set(
    WORKOUT_LOCAL_SESSION_KEY,
    JSON.stringify([
      {
        id: "local-sess-migrate",
        createdAt: "2026-08-01T00:00:00.000Z",
        date: "2026-08-01",
        muscleKeys: ["chest"],
        progressRate: 0.05,
        note: null,
        exercises: [],
        clockStatus: "idle",
        startedAt: null,
        endedAt: null,
        pausedAt: null,
        pausedMs: 0,
        clientRequestId: "sess-key-0001",
      },
    ]),
  );
  map.set(
    ASSISTANT_APPLY_QUEUE_KEY,
    JSON.stringify([
      {
        id: "ai-1",
        kind: "water",
        createdAt: "2026-08-01T00:00:00.000Z",
        body: { kind: "water", ml: 200 },
      },
    ]),
  );

  const ops = readAllOutbox();
  assert.equal(listMealDrafts().length, 1);
  assert.equal(listWaterDrafts()[0]?.ml, 250);
  assert.equal(listWeightDrafts()[0]?.weightKg, 70);
  assert.equal(listDiaryNoteDrafts()[0]?.mood, 4);
  assert.equal(listRewardsDrafts()[0]?.kind, "mark");
  assert.equal(isShoppingSyncDirty(), true);
  assert.equal(listWorkoutSetDrafts()[0]?.exerciseId, "srv-ex");
  assert.equal(listWorkoutFinishDrafts()[0]?.sessionId, "srv-session");
  assert.equal(listWorkoutExerciseDrafts()[0]?.name, "Жим");
  assert.equal(listLocalWorkoutSessions()[0]?.id, "local-sess-migrate");
  assert.equal(listAssistantApplyQueue()[0]?.kind, "water");
  assert.equal(ops.length, 11);
  for (const key of [
    MEAL_DRAFT_QUEUE_KEY,
    WATER_DRAFT_QUEUE_KEY,
    WEIGHT_DRAFT_QUEUE_KEY,
    DIARY_NOTE_DRAFT_QUEUE_KEY,
    REWARDS_DRAFT_QUEUE_KEY,
    SHOPPING_SYNC_DIRTY_KEY,
    WORKOUT_SET_DRAFT_QUEUE_KEY,
    WORKOUT_FINISH_DRAFT_QUEUE_KEY,
    WORKOUT_EXERCISE_DRAFT_QUEUE_KEY,
    WORKOUT_LOCAL_SESSION_KEY,
    ASSISTANT_APPLY_QUEUE_KEY,
  ]) {
    assert.equal(map.get(key) ?? null, null, key);
  }
  assert.ok(map.get(OUTBOX_STORAGE_KEY));
});

test("подход ждёт сессию и не уходит раньше неё", async () => {
  mockStorage();
  const session = createLocalWorkoutSession({ date: "2026-08-24", muscleKeys: ["chest"] });
  const withExercise = addLocalWorkoutExercise(session.id, { name: "Жим", kind: "strength" });
  const exerciseId = withExercise?.exercises[0]?.id ?? "";
  enqueueWorkoutSetDraft({
    sessionId: session.id,
    exerciseId,
    body: { weightKg: 20, reps: 5, clientRequestId: "set-depends-01" },
  });
  const before = readAllOutbox();
  const set = before.find((op) => op.queue === "workout-set");
  const sessionOp = before.find((op) => op.id === session.id);
  assert.ok(set);
  assert.ok(sessionOp);
  assert.equal(isOpBlocked(set, before), true);
  assert.equal(isOpBlocked(sessionOp, before), false);

  const urls: string[] = [];
  const original = globalThis.fetch;
  let allowSession = false;
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    const href = String(url);
    urls.push(href);
    if (href.endsWith("/api/workouts")) {
      if (!allowSession) {
        return { ok: false, status: 500, json: async () => ({}) } as Response;
      }
      return { ok: true, status: 200, json: async () => ({ session: { id: "srv-1", exercises: [] } }) } as Response;
    }
    if (href.includes("/exercises") && !href.includes("/sets")) {
      const body = JSON.parse(String(init?.body)) as { clientRequestId?: string };
      return {
        ok: true,
        status: 200,
        json: async () => ({
          session: {
            id: "srv-1",
            exercises: [{ id: "srv-ex-1", name: "Жим", clientRequestId: body.clientRequestId }],
          },
        }),
      } as Response;
    }
    return { ok: true, status: 200, json: async () => ({ session: { id: "srv-1" } }) } as Response;
  }) as typeof fetch;

  try {
    await flushOutbox({ manual: true });
    assert.equal(urls.some((url) => url.includes("/sets")), false);
    assert.equal(listLocalWorkoutSessions().length, 1);
    allowSession = true;
    await flushOutbox({ manual: true });
    assert.equal(listLocalWorkoutSessions().length, 0);
    assert.equal(listWorkoutSetDrafts().length, 0);
    assert.equal(urls.filter((url) => url.includes("/sets")).length, 1);
  } finally {
    globalThis.fetch = original;
  }
});

test("патч уходит раньше удаления", async () => {
  mockStorage();
  enqueueFailedDelete("2026-08-24", "meal-del");
  enqueueFailedPatch("2026-08-24", "meal-edit", { calories: 10 });
  const calls: string[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    calls.push(`${String(init?.method)} ${String(url)}`);
    return { ok: true, status: 200, json: async () => ({}) } as Response;
  }) as typeof fetch;
  try {
    await flushOutbox({ manual: true });
    const patchAt = calls.findIndex((line) => line.startsWith("PATCH "));
    const deleteAt = calls.findIndex((line) => line.startsWith("DELETE "));
    assert.ok(patchAt >= 0 && deleteAt >= 0);
    assert.ok(patchAt < deleteAt);
  } finally {
    globalThis.fetch = original;
  }
});

test("повтор воды шлёт тот же ключ, 5xx ждёт паузу, 4xx не крутится", async () => {
  mockStorage();
  enqueueWaterDraft("2026-08-24", 250, "water-key-01");
  const bodies: string[] = [];
  const original = globalThis.fetch;
  let status = 500;
  globalThis.fetch = (async (_url: string | URL, init?: RequestInit) => {
    bodies.push(String(init?.body));
    return { ok: status >= 200 && status < 300, status, json: async () => ({ totalMl: 250 }) } as Response;
  }) as typeof fetch;
  try {
    await flushOutbox();
    await flushOutbox();
    assert.equal(bodies.length, 1);
    setOutboxClockForTests(() => Date.now() + 120_000);
    status = 200;
    await flushOutbox();
    assert.equal(bodies.length, 2);
    assert.equal(JSON.parse(bodies[0]!).clientRequestId, "water-key-01");
    assert.equal(JSON.parse(bodies[1]!).clientRequestId, "water-key-01");
    assert.equal(listWaterDrafts().length, 0);

    enqueueWaterDraft("2026-08-24", 200, "water-key-02");
    status = 400;
    const before = bodies.length;
    await flushOutbox();
    await flushOutbox();
    assert.equal(bodies.length, before + 1);
    assert.equal(syncStatusFromOps(loadOps()).kind, "error");
  } finally {
    globalThis.fetch = original;
  }
});

test("чай в outbox уходит на сервер с полем drink", async () => {
  mockStorage();
  enqueueWaterDraft("2026-12-01", 200, "tea-key-01", "tea");
  const bodies: string[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (_url: string | URL, init?: RequestInit) => {
    bodies.push(String(init?.body));
    return { ok: true, status: 200, json: async () => ({ totalMl: 200 }) } as Response;
  }) as typeof fetch;
  try {
    await flushOutbox();
    const body = JSON.parse(bodies[0]!) as { drink?: string; clientRequestId?: string; ml?: number };
    assert.equal(body.drink, "tea");
    assert.equal(body.clientRequestId, "tea-key-01");
    assert.equal(body.ml, 200);
    assert.equal(listWaterDrafts().length, 0);
  } finally {
    globalThis.fetch = original;
  }
});

test("сеть тоже повторяется тем же ключом", async () => {
  mockStorage();
  enqueueWaterDraft("2026-08-24", 100, "water-key-03");
  const original = globalThis.fetch;
  let calls = 0;
  const bodies: string[] = [];
  globalThis.fetch = (async (_url: string | URL, init?: RequestInit) => {
    calls += 1;
    bodies.push(String(init?.body));
    if (calls === 1) throw new TypeError("Failed to fetch");
    return {
      ok: true,
      status: 200,
      json: async () => ({ totalMl: 100 }),
    } as Response;
  }) as typeof fetch;
  try {
    await flushOutbox();
    await flushOutbox();
    assert.equal(calls, 1);
    setOutboxClockForTests(() => Date.now() + 120_000);
    await flushOutbox();
    assert.equal(calls, 2);
    assert.equal(JSON.parse(bodies[0]!).clientRequestId, "water-key-03");
    assert.equal(JSON.parse(bodies[1]!).clientRequestId, "water-key-03");
    assert.equal(listWaterDrafts().length, 0);
  } finally {
    globalThis.fetch = original;
  }
});

test("статус значка: сохранено, ожидание, ошибка", () => {
  assert.deepEqual(syncStatusFromOps([]), { kind: "saved" });
  assert.equal(syncStatusLabel({ kind: "saved" }), "Сохранено");
  const pending = {
    id: "w",
    queue: "water",
    createdAt: "2026-08-01T00:00:00.000Z",
    clientRequestId: "water-key-01",
    dependsOn: null,
    attempts: 1,
    lastError: "network",
    nextAttemptAt: 10,
    terminal: false,
    item: { id: "w", kind: "failed-water" },
  } satisfies OutboxOp;
  assert.deepEqual(syncStatusFromOps([pending]), { kind: "pending", count: 1 });
  assert.equal(syncStatusLabel({ kind: "pending", count: 3 }), "Ждёт отправки: 3");
  assert.deepEqual(syncStatusFromOps([{ ...pending, terminal: true }]), { kind: "error", count: 1 });
  assert.equal(syncStatusLabel({ kind: "error", count: 1 }), "Ошибка отправки");
  const confirm = {
    ...pending,
    id: "c",
    queue: "meal" as const,
    terminal: false,
    item: { kind: "pending-confirm" },
  };
  assert.deepEqual(syncStatusFromOps([confirm]), { kind: "saved" });
});

test("баннер очереди не содержит fetch", () => {
  const banner = readFileSync(new URL("../components/OfflineMealQueueBanner.tsx", import.meta.url), "utf8");
  const sheet = readFileSync(new URL("../components/OfflineQueueSheet.tsx", import.meta.url), "utf8");
  assert.equal(banner.includes("fetch("), false);
  assert.equal(sheet.includes("fetch("), false);
});
