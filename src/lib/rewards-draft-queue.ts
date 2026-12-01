/**
 * Wave R/O — queue chest mark/open while offline (no silent drop).
 */

import { readLegacy, writeLegacy } from "@/lib/outbox/legacy";

export const REWARDS_DRAFT_QUEUE_KEY = "cv-rewards-draft-queue-v1";

export type RewardsDraftBody = {
  source: string;
  action?: "mark" | "open";
  date?: string;
  weekStart?: string;
  challengeKey?: string;
  milestone?: number;
};

export type RewardsDraftItem = {
  id: string;
  kind: "mark" | "open";
  createdAt: string;
  body: RewardsDraftBody;
};

type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribeRewardsDraftQueue(listener: Listener): () => void {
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

function isRewardsDraft(item: unknown): item is RewardsDraftItem {
  if (item == null || typeof item !== "object") return false;
  const row = item as RewardsDraftItem;
  return (
    typeof row.id === "string" &&
    (row.kind === "mark" || row.kind === "open") &&
    row.body != null &&
    typeof row.body === "object"
  );
}

function readQueue(): RewardsDraftItem[] {
  return readLegacy("rewards", REWARDS_DRAFT_QUEUE_KEY, isRewardsDraft);
}

function writeQueue(items: RewardsDraftItem[]): void {
  writeLegacy("rewards", REWARDS_DRAFT_QUEUE_KEY, items, 20);
  notify();
}

export function listRewardsDrafts(): RewardsDraftItem[] {
  return readQueue();
}

export function countRewardsDrafts(): number {
  return readQueue().length;
}

function newId(prefix: string): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${prefix}-${Date.now()}`;
}

/**
 * Enqueue a rewards POST. Dedupes mark-by-date and keeps a single open draft.
 */
export function enqueueRewardsDraft(body: RewardsDraftBody): string {
  const kind: "mark" | "open" = body.action === "open" || body.source === "next" ? "open" : "mark";
  let items = readQueue();

  if (kind === "mark" && body.date) {
    items = items.filter(
      (i) => !(i.kind === "mark" && i.body.date === body.date),
    );
  }
  if (kind === "open") {
    items = items.filter((i) => i.kind !== "open");
  }

  const id = newId(`rewards-${kind}`);
  items.push({
    id,
    kind,
    createdAt: new Date().toISOString(),
    body: { ...body },
  });
  writeQueue(items);
  return id;
}

export function removeRewardsDraft(id: string): void {
  writeQueue(readQueue().filter((i) => i.id !== id));
}

export function resetRewardsDraftQueueForTests(): void {
  writeQueue([]);
}
