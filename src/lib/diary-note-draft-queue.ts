/**
 * Offline queue for PUT /api/diary-note (Wave U evening check-in).
 */

import { applyOptimisticDiaryMood } from "@/lib/ration-day-cache-optimistic";
import { readLegacy, writeLegacy } from "@/lib/outbox/legacy";

export const DIARY_NOTE_DRAFT_QUEUE_KEY = "cv-diary-note-draft-queue-v1";

export type DiaryNoteDraftItem = {
  id: string;
  kind: "failed-diary-note";
  createdAt: string;
  date: string;
  note: string;
  mood: number | null;
};

type Listener = () => void;

const listeners = new Set<Listener>();

export function subscribeDiaryNoteDraftQueue(listener: Listener): () => void {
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

function isDiaryNoteDraft(item: unknown): item is DiaryNoteDraftItem {
  if (item == null || typeof item !== "object") return false;
  const row = item as DiaryNoteDraftItem;
  return (
    typeof row.id === "string" &&
    row.kind === "failed-diary-note" &&
    typeof row.date === "string" &&
    typeof row.note === "string"
  );
}

function readQueue(): DiaryNoteDraftItem[] {
  return readLegacy("diary-note", DIARY_NOTE_DRAFT_QUEUE_KEY, isDiaryNoteDraft);
}

function writeQueue(items: DiaryNoteDraftItem[]): void {
  writeLegacy("diary-note", DIARY_NOTE_DRAFT_QUEUE_KEY, items, 20);
  notify();
}

export function listDiaryNoteDrafts(): DiaryNoteDraftItem[] {
  return readQueue();
}

export function countDiaryNoteDrafts(): number {
  return readQueue().length;
}

export function enqueueDiaryNoteDraft(input: {
  date: string;
  note: string;
  mood: number | null;
}): string {
  // One draft per day — latest mood wins.
  const items = readQueue().filter((item) => item.date !== input.date);
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `diary-${Date.now()}`;
  items.push({
    id,
    kind: "failed-diary-note",
    createdAt: new Date().toISOString(),
    date: input.date,
    note: input.note,
    mood: input.mood,
  });
  writeQueue(items);
  try {
    if (input.mood != null) {
      applyOptimisticDiaryMood(input.date, input.mood);
    }
  } catch {
    // ignore
  }
  return id;
}

export function removeDiaryNoteDraft(id: string): void {
  writeQueue(readQueue().filter((item) => item.id !== id));
}
