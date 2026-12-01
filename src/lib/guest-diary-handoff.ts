/**
 * Результат гостевого фото живёт до входа и открывает подтверждение на сегодня.
 */

import { toDateKeyTz } from "@/lib/dates";
import { upsertPendingConfirmDraft } from "@/lib/meal-draft-queue";
import type { FoodRecognitionResult } from "@/lib/food-types";
import type { RecognitionResponse } from "@/types";

export const GUEST_DIARY_KEY = "cv-guest-diary-v1";

export type GuestDiaryPayload = {
  imagePath?: string;
  recognition: FoodRecognitionResult;
  savedAt: string;
};

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem"> | null | undefined;

function store(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function saveGuestDiaryResult(
  result: { imagePath?: string; recognition: FoodRecognitionResult },
  storage: StorageLike = store(),
): void {
  if (!storage || !result.recognition) return;
  const payload: GuestDiaryPayload = {
    imagePath: result.imagePath,
    recognition: result.recognition,
    savedAt: new Date().toISOString(),
  };
  try {
    storage.setItem(GUEST_DIARY_KEY, JSON.stringify(payload));
  } catch {
    // квота
  }
}

export function readGuestDiaryResult(storage: StorageLike = store()): GuestDiaryPayload | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(GUEST_DIARY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GuestDiaryPayload;
    if (!parsed?.recognition || typeof parsed.recognition !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearGuestDiaryResult(storage: StorageLike = store()): void {
  try {
    storage?.removeItem(GUEST_DIARY_KEY);
  } catch {
    // ignore
  }
}

/** Кладёт гостевой результат в черновик подтверждения на сегодня и снимает ключ. */
export function stageGuestDiaryForToday(
  storage: StorageLike = store(),
  todayKey = toDateKeyTz(new Date()),
): boolean {
  const payload = readGuestDiaryResult(storage);
  if (!payload) return false;
  const result: RecognitionResponse = {
    imagePath: payload.imagePath ?? "",
    recognition: payload.recognition,
  };
  upsertPendingConfirmDraft(todayKey, result, "guest-diary");
  clearGuestDiaryResult(storage);
  return true;
}
