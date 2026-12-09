/**
 * Один отправитель очереди. Старые флашеры зала остаются его шагами:
 * сессия и упражнения умеют переносить id подходов.
 */

import { isLikelyOfflineError } from "@/lib/connectivity";
import { markOutboxSessionExpired } from "@/lib/outbox/session-expired";
import { notifyChestQueueRefresh } from "@/lib/chest-queue-refresh";
import {
  clearOfflineQueueFlushError,
  markOfflineQueueFlushError,
} from "@/lib/offline-queue-flush-errors";
import { emitMascotReaction } from "@/lib/mascot-reactions";
import { notifyFoodSaved } from "@/lib/open-food-camera";
import { notifyWaterLogged } from "@/lib/open-water-quick";
import { withBasePath } from "@/lib/paths";
import { setOptimisticWaterTotal } from "@/lib/ration-day-cache-optimistic";
import { isNetworkFetchError, recognizePhotoFile } from "@/lib/recognize-photo-client";
import { loadList } from "@/lib/shopping-list";
import {
  removeAssistantApply,
  type PendingAssistantApply,
} from "@/lib/assistant-apply-queue";
import {
  removeDiaryNoteDraft,
  type DiaryNoteDraftItem,
} from "@/lib/diary-note-draft-queue";
import {
  pendingRecognitionToFile,
  removeMealDraft,
  upsertPendingConfirmDraft,
  type FailedDeleteDraft,
  type FailedPatchDraft,
  type FailedSaveDraft,
  type PendingRecognitionDraft,
} from "@/lib/meal-draft-queue";
import { removeRewardsDraft, type RewardsDraftItem } from "@/lib/rewards-draft-queue";
import { clearShoppingSyncDirty, isShoppingSyncDirty } from "@/lib/shopping-sync-draft";
import {
  ensureWaterDraftRequestId,
  removeWaterDraft,
  type WaterDraftItem,
} from "@/lib/water-draft-queue";
import {
  ensureWeightDraftRequestId,
  patchWeightDraft,
  removeWeightDraft,
  type WeightDraftItem,
} from "@/lib/weight-draft-queue";
import { flushWorkoutExerciseDrafts } from "@/lib/workout-exercise-draft-flush";
import { flushLocalWorkoutSessions } from "@/lib/workout-local-session-flush";
import {
  ensureWorkoutSetDraftRequestId,
  removeWorkoutFinishDraft,
  removeWorkoutSetDraft,
  type WorkoutFinishDraftItem,
  type WorkoutSetDraftItem,
} from "@/lib/workout-set-draft-queue";
import { readAllOutbox } from "@/lib/outbox/snapshot";
import { genericSendOps, isOpBlocked } from "@/lib/outbox/status";
import {
  type OutboxOp,
  loadOps,
  noteOutboxHttp,
  noteOutboxNetwork,
  outboxRunStrict,
  outboxWillSend,
} from "@/lib/outbox/store";

export type OutboxFlushResult = {
  flushed: number;
  recognized: number;
  lastSessionId: string | null;
  lastSession: unknown | null;
  lastProgress: unknown | null;
  lastCompare: unknown | null;
};

type SendOutcome = "ok" | "continue" | "stop";

const recognitionListeners = new Set<(date: string) => void>();
const flushedListeners = new Set<() => void>();

let shoppingUserId: string | null = null;
let sending = false;
let inflight: Promise<OutboxFlushResult> | null = null;

export function setOutboxShoppingUser(userId: string | null): void {
  shoppingUserId = userId;
}

export function outboxIsSending(): boolean {
  return sending;
}

export function subscribeOutboxRecognition(listener: (date: string) => void): () => void {
  recognitionListeners.add(listener);
  return () => {
    recognitionListeners.delete(listener);
  };
}

export function subscribeOutboxFlushed(listener: () => void): () => void {
  flushedListeners.add(listener);
  return () => {
    flushedListeners.delete(listener);
  };
}

export function flushOutbox(opts?: { manual?: boolean }): Promise<OutboxFlushResult> {
  if (inflight) return inflight;
  const manual = opts?.manual === true;
  inflight = outboxRunStrict(!manual, () => executeFlush()).finally(() => {
    inflight = null;
  });
  return inflight;
}

async function executeFlush(): Promise<OutboxFlushResult> {
  sending = true;
  const result: OutboxFlushResult = {
    flushed: 0,
    recognized: 0,
    lastSessionId: null,
    lastSession: null,
    lastProgress: null,
    lastCompare: null,
  };
  try {
    readAllOutbox();
    const local = await flushLocalWorkoutSessions();
    result.flushed += local.flushed;
    result.lastSessionId = local.lastSessionId;
    result.lastSession = local.lastSession;

    const exercises = await flushWorkoutExerciseDrafts();
    result.flushed += exercises.flushed;
    if (exercises.lastSession) result.lastSession = exercises.lastSession;

    const ops = genericSendOps(loadOps());
    for (const op of ops) {
      const fresh = loadOps();
      if (isOpBlocked(op, fresh)) continue;
      if (!outboxWillSend(op.id)) continue;
      const outcome = await sendOp(op, result);
      if (outcome === "stop") break;
    }
  } finally {
    sending = false;
  }
  if (result.flushed > 0) emitMascotReaction("save");
  if (result.flushed > 0 || result.recognized > 0) {
    for (const listener of flushedListeners) {
      try {
        listener();
      } catch {
        // ignore
      }
    }
  }
  return result;
}

async function sendOp(op: OutboxOp, result: OutboxFlushResult): Promise<SendOutcome> {
  const kind = op.item && typeof op.item === "object" ? (op.item as { kind?: string }).kind : "";
  try {
    if (kind === "pending-recognition") return await sendRecognition(op.item as PendingRecognitionDraft, result);
    if (kind === "failed-save") return await sendMealSave(op.item as FailedSaveDraft, result);
    if (kind === "failed-patch") return await sendMealPatch(op.item as FailedPatchDraft, result);
    if (kind === "failed-delete") return await sendMealDelete(op.item as FailedDeleteDraft, result);
    if (op.queue === "water") return await sendWater(op.item as WaterDraftItem, result);
    if (op.queue === "weight") return await sendWeight(op.item as WeightDraftItem, result);
    if (op.queue === "diary-note") return await sendDiary(op.item as DiaryNoteDraftItem, result);
    if (op.queue === "workout-set") return await sendWorkoutSet(op.item as WorkoutSetDraftItem, result);
    if (op.queue === "workout-finish") return await sendWorkoutFinish(op.item as WorkoutFinishDraftItem, result);
    if (op.queue === "shopping") return await sendShopping(result);
    if (op.queue === "assistant") return await sendAssistant(op.item as PendingAssistantApply, result);
    if (op.queue === "rewards") return await sendRewards(op.item as RewardsDraftItem, result);
  } catch (error) {
    if (isLikelyOfflineError(error) || isNetworkFetchError(error)) {
      noteOutboxNetwork(op.id, "network");
      return "stop";
    }
  }
  return "continue";
}

function succeed(id: string, remove: () => void, result: OutboxFlushResult): SendOutcome {
  clearOfflineQueueFlushError(id);
  remove();
  result.flushed += 1;
  return "ok";
}

function failHttp(id: string, status: number, error: string): SendOutcome {
  if (status === 401) {
    noteOutboxNetwork(id, "Сессия истекла");
    markOutboxSessionExpired();
    return "stop";
  }
  noteOutboxHttp(id, status, error);
  if (status >= 500 || status === 408 || status === 429) return "stop";
  markOfflineQueueFlushError(id);
  return "continue";
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    return (await response.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function sendRecognition(
  item: PendingRecognitionDraft,
  result: OutboxFlushResult,
): Promise<SendOutcome> {
  let file: File | null = null;
  try {
    file = await pendingRecognitionToFile(item);
  } catch (error) {
    if (isNetworkFetchError(error)) {
      noteOutboxNetwork(item.id, "network");
      return "stop";
    }
  }
  if (!file) {
    removeMealDraft(item.id);
    return "continue";
  }
  try {
    const recognized = await recognizePhotoFile(file, {
      restaurantMode: item.restaurantMode,
      barcode: item.barcode,
    });
    upsertPendingConfirmDraft(item.selectedDate, recognized);
    removeMealDraft(item.id);
    result.recognized += 1;
    for (const listener of recognitionListeners) {
      try {
        listener(item.selectedDate);
      } catch {
        // ignore
      }
    }
    return "ok";
  } catch (error) {
    if (isNetworkFetchError(error)) {
      noteOutboxNetwork(item.id, "network");
      return "stop";
    }
    removeMealDraft(item.id);
    return "continue";
  }
}

async function sendMealSave(item: FailedSaveDraft, result: OutboxFlushResult): Promise<SendOutcome> {
  const response = await fetch(withBasePath("/api/meals"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(item.body),
  });
  if (!response.ok) return failHttp(item.id, response.status, "meal-save");
  return succeed(item.id, () => removeMealDraft(item.id), result);
}

async function sendMealPatch(item: FailedPatchDraft, result: OutboxFlushResult): Promise<SendOutcome> {
  const response = await fetch(withBasePath(`/api/meals/${item.mealId}`), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(item.patch),
  });
  if (response.status === 404) {
    removeMealDraft(item.id);
    return "continue";
  }
  if (!response.ok) return failHttp(item.id, response.status, "meal-patch");
  return succeed(item.id, () => removeMealDraft(item.id), result);
}

async function sendMealDelete(item: FailedDeleteDraft, result: OutboxFlushResult): Promise<SendOutcome> {
  const response = await fetch(withBasePath(`/api/meals/${item.mealId}`), { method: "DELETE" });
  if (response.ok || response.status === 404) {
    return succeed(item.id, () => removeMealDraft(item.id), result);
  }
  return failHttp(item.id, response.status, "meal-delete");
}

async function sendWater(item: WaterDraftItem, result: OutboxFlushResult): Promise<SendOutcome> {
  const clientRequestId = ensureWaterDraftRequestId(item.id);
  const response = await fetch(withBasePath("/api/water"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      date: item.selectedDate,
      ml: item.ml,
      clientRequestId,
      ...(item.drink === "tea" || item.drink === "coffee" ? { drink: item.drink } : {}),
    }),
  });
  if (!response.ok) return failHttp(item.id, response.status, "water");
  const data = await readJson(response);
  if (typeof data.totalMl === "number") {
    setOptimisticWaterTotal(item.selectedDate, data.totalMl, {
      target: typeof data.target === "number" ? data.target : undefined,
    });
  }
  notifyWaterLogged();
  return succeed(item.id, () => removeWaterDraft(item.id), result);
}

async function sendWeight(item: WeightDraftItem, result: OutboxFlushResult): Promise<SendOutcome> {
  const clientRequestId = ensureWeightDraftRequestId(item.id);
  const response = await fetch(withBasePath("/api/weights"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      date: item.date,
      weightKg: item.weightKg,
      measuredAt: item.measuredAt,
      note: item.note,
      confirmReplace: item.confirmReplace === true,
      clientRequestId,
    }),
  });
  if (response.status === 409) {
    const conflict = await readJson(response);
    const existing = (conflict.conflict as { weightKg?: number } | undefined)?.weightKg;
    patchWeightDraft(item.id, {
      conflictExistingKg: typeof existing === "number" ? existing : item.weightKg,
    });
    noteOutboxHttp(item.id, 409, "weight-conflict");
    markOfflineQueueFlushError(item.id);
    return "continue";
  }
  if (!response.ok) return failHttp(item.id, response.status, "weight");
  return succeed(item.id, () => removeWeightDraft(item.id), result);
}

async function sendDiary(item: DiaryNoteDraftItem, result: OutboxFlushResult): Promise<SendOutcome> {
  const response = await fetch(withBasePath("/api/diary-note"), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ date: item.date, note: item.note, mood: item.mood }),
  });
  if (!response.ok) return failHttp(item.id, response.status, "diary");
  return succeed(item.id, () => removeDiaryNoteDraft(item.id), result);
}

async function sendWorkoutSet(
  item: WorkoutSetDraftItem,
  result: OutboxFlushResult,
): Promise<SendOutcome> {
  const clientRequestId = ensureWorkoutSetDraftRequestId(item.id);
  const response = await fetch(withBasePath(`/api/workouts/exercises/${item.exerciseId}/sets`), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...item.body, clientRequestId }),
  });
  if (!response.ok) return failHttp(item.id, response.status, "workout-set");
  const data = await readJson(response);
  if (data.session) result.lastSession = data.session;
  return succeed(item.id, () => removeWorkoutSetDraft(item.id), result);
}

async function sendWorkoutFinish(
  item: WorkoutFinishDraftItem,
  result: OutboxFlushResult,
): Promise<SendOutcome> {
  const response = await fetch(withBasePath(`/api/workouts/${item.sessionId}`), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ clock: "finish" }),
  });
  if (!response.ok) return failHttp(item.id, response.status, "workout-finish");
  const data = await readJson(response);
  if (data.session) result.lastSession = data.session;
  if (data.progress) result.lastProgress = data.progress;
  if ("compare" in data) result.lastCompare = data.compare ?? null;
  return succeed(item.id, () => removeWorkoutFinishDraft(item.id), result);
}

async function sendShopping(result: OutboxFlushResult): Promise<SendOutcome> {
  if (!isShoppingSyncDirty()) return "continue";
  if (!shoppingUserId) return "continue";
  const items = loadList({ userId: shoppingUserId });
  const response = await fetch(withBasePath("/api/shopping-list"), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items }),
  });
  if (!response.ok) return failHttp("shopping-sync", response.status, "shopping");
  clearOfflineQueueFlushError("shopping-sync");
  clearShoppingSyncDirty();
  result.flushed += 1;
  return "ok";
}

async function sendAssistant(item: PendingAssistantApply, result: OutboxFlushResult): Promise<SendOutcome> {
  const response = await fetch(withBasePath("/api/assistant/apply"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(item.body),
  });
  if (!response.ok) return failHttp(item.id, response.status, "assistant");
  if (
    item.kind === "photo" ||
    item.kind === "meals" ||
    item.kind === "patchMeals" ||
    item.kind === "deleteMeals"
  ) {
    notifyFoodSaved();
  }
  if (item.kind === "water") notifyWaterLogged();
  return succeed(item.id, () => removeAssistantApply(item.id), result);
}

async function sendRewards(item: RewardsDraftItem, result: OutboxFlushResult): Promise<SendOutcome> {
  const response = await fetch(withBasePath("/api/rewards"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(item.body),
  });
  if (!response.ok) return failHttp(item.id, response.status, "rewards");
  notifyChestQueueRefresh();
  return succeed(item.id, () => removeRewardsDraft(item.id), result);
}
