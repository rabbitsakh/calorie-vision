import { applyOptimisticWater } from "@/lib/ration-day-cache-optimistic";
import { readLegacy, writeLegacy } from "@/lib/outbox/legacy";
import { newClientRequestId, normalizeClientRequestId } from "@/lib/meal-request-id";

export const WATER_DRAFT_QUEUE_KEY = "cv-water-draft-queue-v1";

export type WaterDraftItem = {
  id: string;
  kind: "failed-water";
  createdAt: string;
  selectedDate: string;
  ml: number;
  clientRequestId?: string;
  /** tea | coffee. Нет поля — вода, как у старых черновиков. */
  drink?: "tea" | "coffee" | null;
};

type Listener = () => void;

const listeners = new Set<Listener>();

export function subscribeWaterDraftQueue(listener: Listener): () => void {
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

function isWaterDraft(item: unknown): item is WaterDraftItem {
  if (item == null || typeof item !== "object") return false;
  const row = item as WaterDraftItem;
  return (
    typeof row.id === "string" &&
    row.kind === "failed-water" &&
    typeof row.selectedDate === "string" &&
    typeof row.ml === "number"
  );
}

function readQueue(): WaterDraftItem[] {
  return readLegacy("water", WATER_DRAFT_QUEUE_KEY, isWaterDraft);
}

function writeQueue(items: WaterDraftItem[]): void {
  writeLegacy("water", WATER_DRAFT_QUEUE_KEY, items, 40);
  notify();
}

export function listWaterDrafts(): WaterDraftItem[] {
  return readQueue();
}

export function countWaterDrafts(): number {
  return readQueue().length;
}

export function enqueueWaterDraft(
  selectedDate: string,
  ml: number,
  clientRequestId?: string | null,
  drink?: "tea" | "coffee" | null,
): string {
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `water-${Date.now()}`;
  const items = readQueue();
  items.push({
    id,
    kind: "failed-water",
    createdAt: new Date().toISOString(),
    selectedDate,
    ml,
    clientRequestId: normalizeClientRequestId(clientRequestId) ?? newClientRequestId(),
    ...(drink === "tea" || drink === "coffee" ? { drink } : {}),
  });
  writeQueue(items);
  // Wave S — keep ration-day cache in sync for offline reloads.
  try {
    applyOptimisticWater(selectedDate, ml);
  } catch {
    // ignore
  }
  return id;
}

export function ensureWaterDraftRequestId(id: string): string | null {
  const items = readQueue();
  const index = items.findIndex((item) => item.id === id);
  if (index < 0) return null;
  const existing = normalizeClientRequestId(items[index]?.clientRequestId);
  if (existing) return existing;
  const clientRequestId = newClientRequestId();
  items[index] = { ...items[index]!, clientRequestId };
  writeQueue(items);
  return clientRequestId;
}

export function removeWaterDraft(id: string): void {
  writeQueue(readQueue().filter((item) => item.id !== id));
}
