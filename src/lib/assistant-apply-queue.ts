/**
 * Wave A6 — queue assistant apply (photo / meals / routine) while offline.
 * No LLM offline: only flush already-built confirm payloads when back online.
 */

import { readLegacy, writeLegacy } from "@/lib/outbox/legacy";

export const ASSISTANT_APPLY_QUEUE_KEY = "cv-assistant-apply-queue-v1";

export type AssistantApplyKind =
  | "photo"
  | "meals"
  | "routine"
  | "shopping"
  | "start"
  | "startEmpty"
  | "repeat"
  | "patchWorkout"
  | "water"
  | "weight"
  | "deleteMeals"
  | "patchMeals";

export type PendingAssistantApply = {
  id: string;
  kind: AssistantApplyKind;
  createdAt: string;
  /** Body for POST /api/assistant/apply */
  body: Record<string, unknown>;
};

type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribeAssistantApplyQueue(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notify(): void {
  for (const l of listeners) {
    try {
      l();
    } catch {
      // ignore
    }
  }
}

function isAssistantApply(item: unknown): item is PendingAssistantApply {
  if (item == null || typeof item !== "object") return false;
  const row = item as PendingAssistantApply;
  return (
    typeof row.id === "string" &&
    typeof row.kind === "string" &&
    row.body != null &&
    typeof row.body === "object"
  );
}

function readQueue(): PendingAssistantApply[] {
  return readLegacy("assistant", ASSISTANT_APPLY_QUEUE_KEY, isAssistantApply);
}

function writeQueue(items: PendingAssistantApply[]): void {
  writeLegacy("assistant", ASSISTANT_APPLY_QUEUE_KEY, items, 40);
  notify();
}

export function listAssistantApplyQueue(): PendingAssistantApply[] {
  return readQueue();
}

export function countAssistantApplyQueue(): number {
  return readQueue().length;
}

export function enqueueAssistantApply(
  kind: AssistantApplyKind,
  body: Record<string, unknown>,
): string {
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `aa-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const item: PendingAssistantApply = {
    id,
    kind,
    createdAt: new Date().toISOString(),
    body: { ...body, kind },
  };
  writeQueue([...readQueue(), item]);
  return id;
}

export function removeAssistantApply(id: string): void {
  writeQueue(readQueue().filter((i) => i.id !== id));
}

export function clearAssistantApplyQueue(): void {
  writeQueue([]);
}
