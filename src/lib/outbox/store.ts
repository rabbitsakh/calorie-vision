/**
 * Единое хранилище офлайн-операций (L3).
 * Рабочая копия — localStorage. Если запись не влезла, держим память и зеркало в IndexedDB.
 */

import { normalizeClientRequestId } from "@/lib/meal-request-id";

export const OUTBOX_STORAGE_KEY = "cv-outbox-v1";

export type OutboxQueue =
  | "meal"
  | "water"
  | "weight"
  | "diary-note"
  | "rewards"
  | "shopping"
  | "workout-set"
  | "workout-finish"
  | "workout-exercise"
  | "workout-session"
  | "assistant";

export type OutboxOp = {
  id: string;
  queue: OutboxQueue;
  createdAt: string;
  clientRequestId: string | null;
  /** Id другой операции, без которой эту слать рано (подход после сессии). */
  dependsOn: string | null;
  attempts: number;
  lastError: string | null;
  /** Метка времени, раньше которой автоповтор не идёт. */
  nextAttemptAt: number | null;
  /** 4xx: сами больше не шлём, пока человек не нажмёт «Повторить». */
  terminal: boolean;
  item: unknown;
};

type Listener = () => void;

const listeners = new Set<Listener>();

let fallbackStore: Storage | null = null;
let fallbackOps: OutboxOp[] | null = null;
let strict = false;
let clock = (): number => Date.now();

export function subscribeOutbox(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notify(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // подписчик не должен ронять очередь
    }
  }
}

function getStorage(): Storage | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage;
  } catch {
    return null;
  }
}

function parseOps(raw: string | null): OutboxOp[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isOutboxOp);
  } catch {
    return [];
  }
}

function isOutboxOp(value: unknown): value is OutboxOp {
  if (value == null || typeof value !== "object") return false;
  const row = value as OutboxOp;
  return typeof row.id === "string" && typeof row.queue === "string" && row.item != null;
}

export function loadOps(): OutboxOp[] {
  const storage = getStorage();
  if (!storage) return [];
  if (fallbackStore === storage && fallbackOps) return fallbackOps;
  try {
    return parseOps(storage.getItem(OUTBOX_STORAGE_KEY));
  } catch {
    return fallbackStore === storage ? (fallbackOps ?? []) : [];
  }
}

export function saveOps(ops: OutboxOp[], opts?: { silent?: boolean }): void {
  const storage = getStorage();
  const next = ops.slice(-200);
  if (storage) {
    try {
      if (next.length === 0) storage.removeItem(OUTBOX_STORAGE_KEY);
      else storage.setItem(OUTBOX_STORAGE_KEY, JSON.stringify(next));
      if (fallbackStore === storage) {
        fallbackStore = null;
        fallbackOps = null;
      }
    } catch {
      fallbackStore = storage;
      fallbackOps = next;
    }
  }
  void mirrorToIdb(next);
  if (!opts?.silent) notify();
}

export function outboxNow(): number {
  return clock();
}

export function setOutboxClockForTests(fn: (() => number) | null): void {
  clock = fn ?? (() => Date.now());
}

/** Автоповтор уважает паузу и 4xx. Прямой вызов флаша и «Повторить» — нет. */
export function outboxRunStrict<T>(strictMode: boolean, run: () => Promise<T>): Promise<T> {
  const previous = strict;
  strict = strictMode;
  return Promise.resolve()
    .then(run)
    .finally(() => {
      strict = previous;
    });
}

export function outboxWillSend(id: string): boolean {
  if (!strict) return true;
  const op = loadOps().find((row) => row.id === id);
  if (!op) return true;
  if (op.terminal) return false;
  if (op.nextAttemptAt != null && op.nextAttemptAt > outboxNow()) return false;
  return true;
}

export function outboxBackoffMs(attempts: number): number {
  const step = Math.min(6, Math.max(1, attempts));
  return Math.min(60_000, 1000 * 2 ** (step - 1));
}

export function noteOutboxHttp(id: string, status: number, error: string): void {
  const terminal = status >= 400 && status < 500 && status !== 408 && status !== 429;
  noteOutboxFailure(id, error, terminal);
}

export function noteOutboxNetwork(id: string, error: string): void {
  noteOutboxFailure(id, error, false);
}

function noteOutboxFailure(id: string, error: string, terminal: boolean): void {
  const ops = loadOps();
  const index = ops.findIndex((row) => row.id === id);
  if (index < 0) return;
  const prev = ops[index]!;
  const attempts = prev.attempts + 1;
  const next = ops.slice();
  next[index] = {
    ...prev,
    attempts,
    terminal,
    lastError: error.slice(0, 180),
    nextAttemptAt: terminal ? null : outboxNow() + outboxBackoffMs(attempts),
  };
  saveOps(next);
}

export function clearOutboxFailure(id: string): void {
  const ops = loadOps();
  const index = ops.findIndex((row) => row.id === id);
  if (index < 0) return;
  const prev = ops[index]!;
  if (!prev.terminal && prev.lastError == null && prev.attempts === 0) return;
  const next = ops.slice();
  next[index] = {
    ...prev,
    terminal: false,
    lastError: null,
    nextAttemptAt: null,
  };
  saveOps(next);
}

type QueueDraft = {
  id: string;
  createdAt?: string;
  item: unknown;
};

export function replaceQueue(
  queue: OutboxQueue,
  drafts: QueueDraft[],
  opts?: { silent?: boolean },
): void {
  const prev = loadOps();
  const previousById = new Map(
    prev.filter((row) => row.queue === queue).map((row) => [row.id, row]),
  );
  const kept = prev.filter((row) => row.queue !== queue);
  const written = drafts.map((draft) => {
    const old = previousById.get(draft.id);
    const item = draft.item;
    const confirmReplace = Boolean(
      item && typeof item === "object" && (item as { confirmReplace?: boolean }).confirmReplace,
    );
    return {
      id: draft.id,
      queue,
      createdAt:
        draft.createdAt ??
        old?.createdAt ??
        new Date(outboxNow()).toISOString(),
      clientRequestId: requestIdFromItem(item) ?? old?.clientRequestId ?? null,
      dependsOn: inferDependsOn(queue, item),
      attempts: old?.attempts ?? 0,
      lastError: confirmReplace ? null : (old?.lastError ?? null),
      nextAttemptAt: confirmReplace ? null : (old?.nextAttemptAt ?? null),
      terminal: confirmReplace ? false : (old?.terminal ?? false),
      item,
    } satisfies OutboxOp;
  });
  saveOps([...kept, ...written], opts);
}

function requestIdFromItem(item: unknown): string | null {
  if (!item || typeof item !== "object") return null;
  const row = item as Record<string, unknown>;
  const direct = normalizeClientRequestId(row.clientRequestId);
  if (direct) return direct;
  const body = row.body;
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  const fromBody = normalizeClientRequestId(record.clientRequestId);
  if (fromBody) return fromBody;
  const entries = record.entries;
  if (!Array.isArray(entries)) return null;
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") continue;
    const id = normalizeClientRequestId((entry as Record<string, unknown>).clientRequestId);
    if (id) return id;
  }
  return null;
}

function inferDependsOn(queue: OutboxQueue, item: unknown): string | null {
  if (!item || typeof item !== "object") return null;
  const row = item as { sessionId?: unknown; exerciseId?: unknown };
  const sessionId = typeof row.sessionId === "string" ? row.sessionId : "";
  const exerciseId = typeof row.exerciseId === "string" ? row.exerciseId : "";
  if (queue === "workout-set") {
    if (exerciseId.startsWith("local-ex-")) return exerciseId;
    if (sessionId.startsWith("local-sess-")) return sessionId;
  }
  if (
    (queue === "workout-exercise" || queue === "workout-finish") &&
    sessionId.startsWith("local-sess-")
  ) {
    return sessionId;
  }
  return null;
}

const IDB_NAME = "cv-outbox";
const IDB_STORE = "state";

function mirrorToIdb(ops: OutboxOp[]): void {
  if (typeof indexedDB === "undefined") return;
  try {
    const request = indexedDB.open(IDB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(IDB_STORE)) {
        request.result.createObjectStore(IDB_STORE);
      }
    };
    request.onsuccess = () => {
      try {
        const db = request.result;
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).put(ops, "ops");
        tx.oncomplete = () => db.close();
      } catch {
        // зеркало не обязательно
      }
    };
  } catch {
    // IndexedDB может быть закрыт
  }
}

/** Если localStorage пуст (после очистки сайта или квоты), поднять очередь из IndexedDB. */
export function hydrateOutboxFromIdb(): Promise<void> {
  if (typeof indexedDB === "undefined") return Promise.resolve();
  const storage = getStorage();
  if (!storage) return Promise.resolve();
  try {
    if (storage.getItem(OUTBOX_STORAGE_KEY)) return Promise.resolve();
  } catch {
    // читаем зеркало
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    try {
      const request = indexedDB.open(IDB_NAME, 1);
      request.onerror = finish;
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(IDB_STORE)) {
          request.result.createObjectStore(IDB_STORE);
        }
      };
      request.onsuccess = () => {
        try {
          const db = request.result;
          const tx = db.transaction(IDB_STORE, "readonly");
          const get = tx.objectStore(IDB_STORE).get("ops");
          get.onerror = () => {
            db.close();
            finish();
          };
          get.onsuccess = () => {
            const rows = Array.isArray(get.result) ? get.result.filter(isOutboxOp) : [];
            let empty = true;
            try {
              empty = !storage.getItem(OUTBOX_STORAGE_KEY);
            } catch {
              empty = true;
            }
            if (rows.length > 0 && empty) saveOps(rows, { silent: true });
            db.close();
            finish();
          };
        } catch {
          finish();
        }
      };
    } catch {
      finish();
    }
  });
}
