import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { listWorkoutExerciseDrafts, enqueueWorkoutExerciseDraft } from "./workout-exercise-draft-queue.ts";
import { flushLocalWorkoutSessions } from "./workout-local-session-flush.ts";
import { WORKOUT_LOCAL_SESSION_KEY, listLocalWorkoutSessions } from "./workout-local-session.ts";
import {
  enqueueWorkoutFinishDraft,
  enqueueWorkoutSetDraft,
  listWorkoutFinishDrafts,
  listWorkoutSetDrafts,
} from "./workout-set-draft-queue.ts";
import type { LocalWorkoutSession } from "./workout-local-session.ts";

type FetchCall = { url: string; method: string; body: unknown };

function installStorage(): void {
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
  Object.defineProperty(globalThis, "window", { value: globalThis, configurable: true });
  Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });
}

function session(partial: Partial<LocalWorkoutSession> & Pick<LocalWorkoutSession, "id" | "createdAt">): LocalWorkoutSession {
  return {
    date: "2026-11-02",
    muscleKeys: ["chest"],
    progressRate: 0.05,
    note: "утро",
    exercises: [{ id: `${partial.id}-ex`, name: "Жим", kind: "strength" }],
    clockStatus: "idle",
    startedAt: null,
    endedAt: null,
    pausedAt: null,
    pausedMs: 0,
    ...partial,
  };
}

function saveSessions(items: LocalWorkoutSession[]): void {
  localStorage.setItem(WORKOUT_LOCAL_SESSION_KEY, JSON.stringify(items));
}

function jsonResponse(body: unknown, ok = true): Response {
  return {
    ok,
    status: ok ? 200 : 500,
    json: async () => body,
  } as Response;
}

afterEach(() => {
  delete (globalThis as { window?: unknown }).window;
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

test("пустая очередь ничего не отправляет", async () => {
  installStorage();
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    return jsonResponse({});
  }) as typeof fetch;
  try {
    assert.deepEqual(await flushLocalWorkoutSessions(), {
      flushed: 0,
      lastSessionId: null,
      lastSession: null,
    });
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = original;
  }
});

test("успешная отправка снимает локальную сессию и переносит черновики", async () => {
  installStorage();
  const local = session({
    id: "local-sess-1",
    createdAt: "2026-11-02T08:00:00.000Z",
    exercises: [
      { id: "local-ex-1", name: "Жим", kind: "strength" },
      { id: "local-ex-2", name: "Жим", kind: "strength" },
    ],
  });
  saveSessions([local]);
  enqueueWorkoutSetDraft({
    sessionId: local.id,
    exerciseId: "local-ex-1",
    body: { weightKg: 40, reps: 8 },
  });
  enqueueWorkoutSetDraft({
    sessionId: local.id,
    exerciseId: "local-ex-2",
    body: { weightKg: 42, reps: 6 },
  });
  enqueueWorkoutFinishDraft(local.id);
  enqueueWorkoutExerciseDraft({
    sessionId: local.id,
    name: "Разминка",
    exerciseKind: "strength",
  });

  const calls: FetchCall[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ url: String(url), method: String(init?.method), body });
    if (String(url).endsWith("/api/workouts")) {
      return jsonResponse({ session: { id: "srv-1", exercises: [] } });
    }
    const known = calls.filter((call) => call.url.includes("/exercises")).length;
    const exercises =
      known === 1
        ? [{ id: "srv-ex-a", name: "Жим" }]
        : [
            { id: "srv-ex-a", name: "Жим" },
            { id: "srv-ex-b", name: "Жим" },
          ];
    return jsonResponse({ session: { id: "srv-1", exercises } });
  }) as typeof fetch;

  try {
    const result = await flushLocalWorkoutSessions();
    assert.equal(result.flushed, 1);
    assert.equal(result.lastSessionId, "srv-1");
    assert.equal(listLocalWorkoutSessions().length, 0);
    assert.equal(calls.length, 3);
    assert.equal(calls[0]?.method, "POST");
    assert.equal(String(calls[0]?.url).endsWith("/api/workouts"), true);
    const sessionBody = calls[0]?.body as { clientRequestId?: string; date?: string };
    assert.equal(sessionBody.date, "2026-11-02");
    assert.match(String(sessionBody.clientRequestId), /^[A-Za-z0-9_-]{8,64}$/);
    const exerciseBody = calls[1]?.body as { name?: string; kind?: string; clientRequestId?: string };
    assert.equal(exerciseBody.name, "Жим");
    assert.equal(exerciseBody.kind, "strength");
    assert.match(String(exerciseBody.clientRequestId), /^[A-Za-z0-9_-]{8,64}$/);
    assert.match(String(calls[1]?.url), /\/api\/workouts\/srv-1\/exercises$/);
    assert.deepEqual(
      listWorkoutSetDrafts().map((item) => [item.sessionId, item.exerciseId]),
      [
        ["srv-1", "srv-ex-a"],
        ["srv-1", "srv-ex-b"],
      ],
    );
    assert.equal(listWorkoutFinishDrafts()[0]?.sessionId, "srv-1");
    assert.equal(listWorkoutExerciseDrafts()[0]?.sessionId, "srv-1");
  } finally {
    globalThis.fetch = original;
  }
});

test("ошибка сети и отказ сервера оставляют очередь и не идут дальше", async () => {
  installStorage();
  const older = session({ id: "local-sess-old", createdAt: "2026-11-02T07:00:00.000Z" });
  const newer = session({ id: "local-sess-new", createdAt: "2026-11-02T09:00:00.000Z" });
  saveSessions([older, newer]);

  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    return jsonResponse({ error: "down" }, false);
  }) as typeof fetch;
  try {
    const stopped = await flushLocalWorkoutSessions();
    assert.deepEqual(stopped, { flushed: 0, lastSessionId: null, lastSession: null });
    assert.equal(calls, 1);
    assert.deepEqual(
      listLocalWorkoutSessions().map((item) => item.id),
      ["local-sess-new", "local-sess-old"],
    );
  } finally {
    globalThis.fetch = original;
  }

  saveSessions([
    older,
    session({
      id: "local-sess-new",
      createdAt: "2026-11-02T09:00:00.000Z",
      exercises: [],
    }),
  ]);
  calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    if (calls === 1) return jsonResponse({ session: { id: "srv-new" } });
    throw new Error("network");
  }) as typeof fetch;
  try {
    const partial = await flushLocalWorkoutSessions();
    assert.equal(partial.flushed, 1);
    assert.equal(partial.lastSessionId, "srv-new");
    assert.deepEqual(
      listLocalWorkoutSessions().map((item) => item.id),
      ["local-sess-old"],
    );
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = original;
  }
});

test("сессия без id и битый json не снимаются с очереди", async () => {
  installStorage();
  saveSessions([session({ id: "local-sess-1", createdAt: "2026-11-02T08:00:00.000Z" })]);
  const original = globalThis.fetch;
  let readJson = false;
  globalThis.fetch = (async () => {
    return {
      ok: true,
      status: 200,
      json: async () => {
        readJson = true;
        return { session: {} };
      },
    } as Response;
  }) as typeof fetch;
  try {
    const missing = await flushLocalWorkoutSessions();
    assert.equal(missing.flushed, 0);
    assert.equal(readJson, true);
    assert.equal(listLocalWorkoutSessions().length, 1);
  } finally {
    globalThis.fetch = original;
  }

  globalThis.fetch = (async () => {
    return {
      ok: true,
      status: 200,
      json: async () => {
        throw new Error("bad json");
      },
    } as Response;
  }) as typeof fetch;
  try {
    const broken = await flushLocalWorkoutSessions();
    assert.equal(broken.flushed, 0);
    assert.equal(listLocalWorkoutSessions().length, 1);
  } finally {
    globalThis.fetch = original;
  }
});

test("частично залитые упражнения остаются в очереди, известные черновики уже перенесены", async () => {
  installStorage();
  const local = session({
    id: "local-sess-1",
    createdAt: "2026-11-02T08:00:00.000Z",
    exercises: [
      { id: "local-ex-1", name: "Жим", kind: "strength" },
      { id: "local-ex-2", name: "Тяга", kind: "strength" },
    ],
  });
  const next = session({ id: "local-sess-2", createdAt: "2026-11-02T07:00:00.000Z" });
  saveSessions([local, next]);
  enqueueWorkoutSetDraft({
    sessionId: local.id,
    exerciseId: "local-ex-1",
    body: { reps: 5 },
  });
  enqueueWorkoutSetDraft({
    sessionId: local.id,
    exerciseId: "local-ex-2",
    body: { reps: 6 },
  });

  const original = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    urls.push(String(url));
    if (String(url).endsWith("/api/workouts")) {
      return jsonResponse({ session: { id: "srv-1" } });
    }
    const body = JSON.parse(String(init?.body)) as { name: string };
    if (body.name === "Тяга") return jsonResponse({ error: "no" }, false);
    return jsonResponse({
      session: { id: "srv-1", exercises: [{ id: "srv-ex-1", name: "Жим" }] },
    });
  }) as typeof fetch;

  try {
    const result = await flushLocalWorkoutSessions();
    assert.equal(result.flushed, 0);
    assert.equal(result.lastSessionId, null);
    assert.deepEqual(
      listLocalWorkoutSessions().map((item) => item.id),
      ["local-sess-1", "local-sess-2"],
    );
    assert.equal(urls.filter((url) => url.endsWith("/api/workouts")).length, 1);
    assert.deepEqual(
      listWorkoutSetDrafts().map((item) => [item.sessionId, item.exerciseId]),
      [
        ["srv-1", "srv-ex-1"],
        ["srv-1", "local-ex-2"],
      ],
    );
  } finally {
    globalThis.fetch = original;
  }
});

test("ответ без упражнения не считает сессию отправленной", async () => {
  installStorage();
  saveSessions([
    session({
      id: "local-sess-1",
      createdAt: "2026-11-02T08:00:00.000Z",
      exercises: [{ id: "local-ex-1", name: "Жим", kind: "strength" }],
    }),
  ]);
  enqueueWorkoutSetDraft({
    sessionId: "local-sess-1",
    exerciseId: "local-ex-1",
    body: { reps: 5 },
  });
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL) => {
    if (String(url).endsWith("/api/workouts")) {
      return jsonResponse({ session: { id: "srv-1" } });
    }
    return jsonResponse({ session: { id: "srv-1", exercises: [] } });
  }) as typeof fetch;
  try {
    const result = await flushLocalWorkoutSessions();
    assert.equal(result.flushed, 0);
    assert.equal(listLocalWorkoutSessions().length, 1);
    assert.equal(listWorkoutSetDrafts()[0]?.sessionId, "local-sess-1");
    assert.equal(listWorkoutSetDrafts()[0]?.exerciseId, "local-ex-1");
  } finally {
    globalThis.fetch = original;
  }
});

test("flush прерван после сессии, повтор идёт с тем же ключом и без второй сессии", async () => {
  installStorage();
  saveSessions([
    session({
      id: "local-sess-1",
      createdAt: "2026-11-02T08:00:00.000Z",
      exercises: [{ id: "local-ex-1", name: "Жим", kind: "strength" }],
    }),
  ]);
  const sessions = new Map<string, string>();
  const original = globalThis.fetch;
  let exerciseAttempts = 0;
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    const body = init?.body ? (JSON.parse(String(init.body)) as { clientRequestId?: string; name?: string }) : {};
    if (String(url).endsWith("/api/workouts")) {
      const key = String(body.clientRequestId);
      if (!sessions.has(key)) sessions.set(key, "srv-1");
      return jsonResponse({ session: { id: sessions.get(key), exercises: [] } });
    }
    exerciseAttempts += 1;
    if (exerciseAttempts === 1) return jsonResponse({ error: "обрыв" }, false);
    return jsonResponse({
      session: {
        id: "srv-1",
        exercises: [{ id: "srv-ex-1", name: "Жим", clientRequestId: body.clientRequestId }],
      },
    });
  }) as typeof fetch;

  try {
    const first = await flushLocalWorkoutSessions();
    assert.equal(first.flushed, 0);
    assert.equal(listLocalWorkoutSessions().length, 1);
    const second = await flushLocalWorkoutSessions();
    assert.equal(second.flushed, 1);
    assert.equal(second.lastSessionId, "srv-1");
    assert.equal(sessions.size, 1);
    assert.equal(listLocalWorkoutSessions().length, 0);
  } finally {
    globalThis.fetch = original;
  }
});
