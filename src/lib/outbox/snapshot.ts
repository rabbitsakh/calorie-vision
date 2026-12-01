/** Чтение всех старых очередей, чтобы миграция ключей случилась до значка и отправки. */

import { listAssistantApplyQueue } from "@/lib/assistant-apply-queue";
import { listDiaryNoteDrafts } from "@/lib/diary-note-draft-queue";
import { listMealDrafts } from "@/lib/meal-draft-queue";
import { listRewardsDrafts } from "@/lib/rewards-draft-queue";
import { isShoppingSyncDirty } from "@/lib/shopping-sync-draft";
import { listWaterDrafts } from "@/lib/water-draft-queue";
import { listWeightDrafts } from "@/lib/weight-draft-queue";
import { listWorkoutExerciseDrafts } from "@/lib/workout-exercise-draft-queue";
import { listLocalWorkoutSessions } from "@/lib/workout-local-session";
import { listWorkoutFinishDrafts, listWorkoutSetDrafts } from "@/lib/workout-set-draft-queue";
import { syncStatusFromOps, type SyncStatus } from "@/lib/outbox/status";
import { type OutboxOp, loadOps } from "@/lib/outbox/store";

export function readAllOutbox(): OutboxOp[] {
  listMealDrafts();
  listWaterDrafts();
  listWeightDrafts();
  listDiaryNoteDrafts();
  listRewardsDrafts();
  isShoppingSyncDirty();
  listWorkoutSetDrafts();
  listWorkoutFinishDrafts();
  listWorkoutExerciseDrafts();
  listLocalWorkoutSessions();
  listAssistantApplyQueue();
  return loadOps();
}

export function currentSyncStatus(): SyncStatus {
  return syncStatusFromOps(readAllOutbox());
}
