/** Порядок отправки и значок синхронизации. Без сети и DOM. */

import type { OutboxOp, OutboxQueue } from "@/lib/outbox/store";

export type SyncStatus =
  | { kind: "saved" }
  | { kind: "pending"; count: number }
  | { kind: "error"; count: number };

type LooseItem = {
  kind?: string;
  sessionId?: string;
  exerciseId?: string;
  exercises?: Array<{ id?: string }>;
};

const RANK: Record<OutboxQueue, number> = {
  "workout-session": 10,
  "workout-exercise": 20,
  meal: 40,
  water: 70,
  weight: 80,
  "diary-note": 90,
  "workout-set": 100,
  "workout-finish": 110,
  shopping: 120,
  assistant: 130,
  rewards: 140,
};

function itemOf(op: OutboxOp): LooseItem {
  return op.item && typeof op.item === "object" ? (op.item as LooseItem) : {};
}

export function isPendingConfirm(op: OutboxOp): boolean {
  return op.queue === "meal" && itemOf(op).kind === "pending-confirm";
}

/** Патчи раньше удалений, сессия раньше подхода. */
export function opRank(op: OutboxOp): number {
  const kind = itemOf(op).kind;
  if (kind === "pending-recognition") return 30;
  if (kind === "failed-save") return 40;
  if (kind === "failed-patch") return 50;
  if (kind === "failed-delete") return 60;
  return RANK[op.queue] ?? 200;
}

export function isOpBlocked(op: OutboxOp, ops: OutboxOp[]): boolean {
  if (isPendingConfirm(op)) return true;
  const item = itemOf(op);
  const ids = new Set(ops.map((row) => row.id));
  if (op.dependsOn && ids.has(op.dependsOn)) return true;
  if (item.sessionId && ids.has(item.sessionId)) return true;
  if (item.exerciseId && ids.has(item.exerciseId)) return true;
  if (
    (op.queue === "workout-set" || op.queue === "workout-finish") &&
    item.exerciseId?.startsWith("local-ex-")
  ) {
    const heldBySession = ops.some((row) => {
      if (row.queue !== "workout-session") return false;
      return (itemOf(row).exercises ?? []).some((exercise) => exercise.id === item.exerciseId);
    });
    if (heldBySession) return true;
  }
  if (op.queue === "workout-finish" && item.sessionId) {
    const setsLeft = ops.some((row) => {
      if (row.queue !== "workout-set") return false;
      return itemOf(row).sessionId === item.sessionId;
    });
    if (setsLeft) return true;
  }
  return false;
}

export function orderedSendable(ops: OutboxOp[]): OutboxOp[] {
  return ops
    .filter((op) => !isPendingConfirm(op))
    .slice()
    .sort((a, b) => opRank(a) - opRank(b) || a.createdAt.localeCompare(b.createdAt));
}

/** То, что шлёт общий цикл. Сессию и упражнение зала забирают свои флашеры. */
export function genericSendOps(ops: OutboxOp[]): OutboxOp[] {
  return orderedSendable(ops).filter(
    (op) => op.queue !== "workout-session" && op.queue !== "workout-exercise",
  );
}

export function syncStatusFromOps(ops: OutboxOp[]): SyncStatus {
  const sendable = ops.filter((op) => !isPendingConfirm(op));
  if (sendable.length === 0) return { kind: "saved" };
  if (sendable.some((op) => op.terminal)) return { kind: "error", count: sendable.length };
  return { kind: "pending", count: sendable.length };
}

export function syncStatusLabel(status: SyncStatus): string {
  if (status.kind === "saved") return "Сохранено";
  if (status.kind === "error") return "Ошибка отправки";
  return `Ждёт отправки: ${status.count}`;
}
