/** Offline queue for workout set POSTs + finish PATCHes (parity with meal drafts). */

import { readLegacy, writeLegacy } from "@/lib/outbox/legacy";
import { newClientRequestId, normalizeClientRequestId } from "@/lib/meal-request-id";

export const WORKOUT_SET_DRAFT_QUEUE_KEY = "cv-workout-set-draft-queue-v1";
export const WORKOUT_FINISH_DRAFT_QUEUE_KEY = "cv-workout-finish-draft-queue-v1";

export type WorkoutSetDraftItem = {
  id: string;
  kind: "failed-workout-set";
  createdAt: string;
  sessionId: string;
  exerciseId: string;
  /** POST body for `/api/workouts/exercises/:id/sets`. */
  body: Record<string, unknown>;
};

export type WorkoutFinishDraftItem = {
  id: string;
  kind: "failed-workout-finish";
  createdAt: string;
  sessionId: string;
};

type Listener = () => void;

const listeners = new Set<Listener>();

export function subscribeWorkoutSetDraftQueue(listener: Listener): () => void {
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
      // ignore
    }
  }
}

function isSetDraft(item: unknown): item is WorkoutSetDraftItem {
  if (item == null || typeof item !== "object") return false;
  const row = item as WorkoutSetDraftItem;
  return (
    typeof row.id === "string" &&
    row.kind === "failed-workout-set" &&
    typeof row.sessionId === "string" &&
    typeof row.exerciseId === "string" &&
    row.body != null &&
    typeof row.body === "object"
  );
}

function readQueue(): WorkoutSetDraftItem[] {
  return readLegacy("workout-set", WORKOUT_SET_DRAFT_QUEUE_KEY, isSetDraft);
}

function writeQueue(items: WorkoutSetDraftItem[]): void {
  writeLegacy("workout-set", WORKOUT_SET_DRAFT_QUEUE_KEY, items, 40);
  notify();
}

function isFinishDraft(item: unknown): item is WorkoutFinishDraftItem {
  if (item == null || typeof item !== "object") return false;
  const row = item as WorkoutFinishDraftItem;
  return (
    typeof row.id === "string" &&
    row.kind === "failed-workout-finish" &&
    typeof row.sessionId === "string"
  );
}

function readFinishQueue(): WorkoutFinishDraftItem[] {
  return readLegacy("workout-finish", WORKOUT_FINISH_DRAFT_QUEUE_KEY, isFinishDraft);
}

function writeFinishQueue(items: WorkoutFinishDraftItem[]): void {
  writeLegacy("workout-finish", WORKOUT_FINISH_DRAFT_QUEUE_KEY, items, 20);
  notify();
}

export function listWorkoutSetDrafts(): WorkoutSetDraftItem[] {
  return readQueue();
}

export function listWorkoutSetDraftsForSession(sessionId: string): WorkoutSetDraftItem[] {
  return readQueue().filter((item) => item.sessionId === sessionId);
}

export function countWorkoutSetDrafts(): number {
  return readQueue().length;
}

function withSetRequestId(body: Record<string, unknown>): Record<string, unknown> {
  const existing = normalizeClientRequestId(body.clientRequestId);
  if (existing) return body.clientRequestId === existing ? body : { ...body, clientRequestId: existing };
  return { ...body, clientRequestId: newClientRequestId() };
}

export function enqueueWorkoutSetDraft(input: {
  sessionId: string;
  exerciseId: string;
  body: Record<string, unknown>;
}): string {
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `wset-${Date.now()}`;
  const items = readQueue();
  items.push({
    id,
    kind: "failed-workout-set",
    createdAt: new Date().toISOString(),
    sessionId: input.sessionId,
    exerciseId: input.exerciseId,
    body: withSetRequestId(input.body),
  });
  writeQueue(items);
  return id;
}

export function ensureWorkoutSetDraftRequestId(id: string): string | null {
  const items = readQueue();
  const index = items.findIndex((item) => item.id === id);
  if (index < 0) return null;
  const current = items[index]!;
  const existing = normalizeClientRequestId(current.body.clientRequestId);
  if (existing) return existing;
  const clientRequestId = newClientRequestId();
  items[index] = { ...current, body: { ...current.body, clientRequestId } };
  writeQueue(items);
  return clientRequestId;
}

export function removeWorkoutSetDraft(id: string): void {
  writeQueue(readQueue().filter((item) => item.id !== id));
}

function newDraftId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `wset-${Date.now()}`;
}

/** Переставить черновик только среди подходов того же упражнения. */
export function moveWorkoutSetDraft(id: string, direction: "up" | "down"): boolean {
  const items = readQueue();
  const current = items.find((item) => item.id === id);
  if (!current) return false;
  const positions = items
    .map((item, index) =>
      item.sessionId === current.sessionId && item.exerciseId === current.exerciseId ? index : -1,
    )
    .filter((index) => index >= 0);
  const pos = positions.findIndex((index) => items[index]?.id === id);
  const swap = direction === "up" ? pos - 1 : pos + 1;
  if (pos < 0 || swap < 0 || swap >= positions.length) return false;
  const next = [...items];
  const from = positions[pos]!;
  const to = positions[swap]!;
  const hold = next[from]!;
  next[from] = next[to]!;
  next[to] = hold;
  writeQueue(next);
  return true;
}

/** Вернуть удалённый черновик на прежний индекс среди подходов упражнения. */
export function insertWorkoutSetDraftAt(input: {
  sessionId: string;
  exerciseId: string;
  body: Record<string, unknown>;
  indexAmongExercise: number;
}): string {
  const id = newDraftId();
  const items = readQueue();
  const positions = items
    .map((item, index) =>
      item.sessionId === input.sessionId && item.exerciseId === input.exerciseId ? index : -1,
    )
    .filter((index) => index >= 0);
  const at =
    input.indexAmongExercise >= positions.length
      ? items.length
      : positions[Math.max(0, input.indexAmongExercise)]!;
  const entry: WorkoutSetDraftItem = {
    id,
    kind: "failed-workout-set",
    createdAt: new Date().toISOString(),
    sessionId: input.sessionId,
    exerciseId: input.exerciseId,
    body: withSetRequestId(input.body),
  };
  const next = [...items];
  next.splice(at, 0, entry);
  writeQueue(next);
  return id;
}

export function removeWorkoutSetDraftsForExercise(exerciseId: string): void {
  writeQueue(readQueue().filter((item) => item.exerciseId !== exerciseId));
}

export function getWorkoutSetDraft(id: string): WorkoutSetDraftItem | null {
  return readQueue().find((item) => item.id === id) ?? null;
}

/** Patch queued set body (offline edit before sync). */
export function updateWorkoutSetDraft(
  id: string,
  patch: Record<string, unknown>,
): WorkoutSetDraftItem | null {
  const items = readQueue();
  const idx = items.findIndex((item) => item.id === id);
  if (idx < 0) return null;
  const prev = items[idx]!;
  const next: WorkoutSetDraftItem = {
    ...prev,
    body: { ...prev.body, ...patch },
  };
  items[idx] = next;
  writeQueue(items);
  return next;
}

export function listWorkoutFinishDrafts(): WorkoutFinishDraftItem[] {
  return readFinishQueue();
}

export function countWorkoutFinishDrafts(): number {
  return readFinishQueue().length;
}

/** Total gym drafts (sets + finish) for tab badge / banner. */
export function countWorkoutOfflineDrafts(): number {
  return countWorkoutSetDrafts() + countWorkoutFinishDrafts();
}

/** Include local offline sessions in badge count when helper is available. */
export function countAllWorkoutOfflineDrafts(
  localSessionCount = 0,
): number {
  return countWorkoutOfflineDrafts() + localSessionCount;
}

export function enqueueWorkoutFinishDraft(sessionId: string): string {
  const existing = readFinishQueue().find((item) => item.sessionId === sessionId);
  if (existing) return existing.id;
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `wfin-${Date.now()}`;
  const items = readFinishQueue();
  items.push({
    id,
    kind: "failed-workout-finish",
    createdAt: new Date().toISOString(),
    sessionId,
  });
  writeFinishQueue(items);
  return id;
}

export function removeWorkoutFinishDraft(id: string): void {
  writeFinishQueue(readFinishQueue().filter((item) => item.id !== id));
}

/** Remap local session/exercise ids after an offline session is synced. */
export function remapWorkoutDraftIds(input: {
  sessionIdMap?: Record<string, string>;
  exerciseIdMap?: Record<string, string>;
}): void {
  const sessionMap = input.sessionIdMap ?? {};
  const exerciseMap = input.exerciseIdMap ?? {};
  if (Object.keys(sessionMap).length === 0 && Object.keys(exerciseMap).length === 0) {
    return;
  }

  const sets = readQueue().map((item) => ({
    ...item,
    sessionId: sessionMap[item.sessionId] ?? item.sessionId,
    exerciseId: exerciseMap[item.exerciseId] ?? item.exerciseId,
  }));
  writeQueue(sets);

  const finishes = readFinishQueue().map((item) => ({
    ...item,
    sessionId: sessionMap[item.sessionId] ?? item.sessionId,
  }));
  writeFinishQueue(finishes);
}
