import { applyOptimisticWeight } from "@/lib/ration-day-cache-optimistic";
import { readLegacy, writeLegacy } from "@/lib/outbox/legacy";
import { newClientRequestId, normalizeClientRequestId } from "@/lib/meal-request-id";

export const WEIGHT_DRAFT_QUEUE_KEY = "cv-weight-draft-queue-v1";

export type WeightDraftItem = {
  id: string;
  kind: "failed-weight";
  createdAt: string;
  date: string;
  weightKg: number;
  measuredAt: string;
  note: string | null;
  /** User already confirmed overwrite (QuickSheet conflict or sheet CTA). */
  confirmReplace?: boolean;
  /** Server kg that conflicted on last flush (Wave D). */
  conflictExistingKg?: number | null;
  clientRequestId?: string;
};

type Listener = () => void;

const listeners = new Set<Listener>();

export function subscribeWeightDraftQueue(listener: Listener): () => void {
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

function isWeightDraft(item: unknown): item is WeightDraftItem {
  if (item == null || typeof item !== "object") return false;
  const row = item as WeightDraftItem;
  return (
    typeof row.id === "string" &&
    row.kind === "failed-weight" &&
    typeof row.date === "string" &&
    typeof row.weightKg === "number" &&
    typeof row.measuredAt === "string"
  );
}

function readQueue(): WeightDraftItem[] {
  return readLegacy("weight", WEIGHT_DRAFT_QUEUE_KEY, isWeightDraft);
}

function writeQueue(items: WeightDraftItem[]): void {
  writeLegacy("weight", WEIGHT_DRAFT_QUEUE_KEY, items, 40);
  notify();
}

export function listWeightDrafts(): WeightDraftItem[] {
  return readQueue();
}

export function countWeightDrafts(): number {
  return readQueue().length;
}

export function enqueueWeightDraft(input: {
  date: string;
  weightKg: number;
  measuredAt: string;
  note?: string | null;
  confirmReplace?: boolean;
  clientRequestId?: string | null;
}): string {
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `weight-${Date.now()}`;
  const items = readQueue();
  items.push({
    id,
    kind: "failed-weight",
    createdAt: new Date().toISOString(),
    date: input.date,
    weightKg: input.weightKg,
    measuredAt: input.measuredAt,
    note: input.note ?? null,
    confirmReplace: input.confirmReplace === true ? true : undefined,
    clientRequestId: normalizeClientRequestId(input.clientRequestId) ?? newClientRequestId(),
  });
  writeQueue(items);
  // Wave S — keep ration-day cache in sync for offline reloads.
  try {
    applyOptimisticWeight(input.date, input.weightKg);
  } catch {
    // ignore
  }
  return id;
}

export function ensureWeightDraftRequestId(id: string): string | null {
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

export function removeWeightDraft(id: string): void {
  writeQueue(readQueue().filter((item) => item.id !== id));
}

export function patchWeightDraft(
  id: string,
  patch: Partial<Pick<WeightDraftItem, "confirmReplace" | "conflictExistingKg">>,
): void {
  writeQueue(
    readQueue().map((item) => (item.id === id ? { ...item, ...patch } : item)),
  );
}
