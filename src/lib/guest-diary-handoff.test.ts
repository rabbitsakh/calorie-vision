import assert from "node:assert/strict";
import test from "node:test";
import { getPendingConfirmDraft } from "./meal-draft-queue.ts";
import {
  GUEST_DIARY_KEY,
  readGuestDiaryResult,
  saveGuestDiaryResult,
  stageGuestDiaryForToday,
} from "./guest-diary-handoff.ts";
import type { FoodRecognitionResult } from "./food-types.ts";

function memory(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

const recognition = {
  dishName: "Гречка",
  calories: 180,
  items: [],
} as FoodRecognitionResult;

test("гость сохраняет результат и после входа он становится подтверждением", () => {
  const storage = memory();
  (globalThis as { localStorage?: Storage; window?: { localStorage: Storage } }).localStorage = storage;
  (globalThis as { window?: { localStorage: Storage } }).window = { localStorage: storage };
  assert.equal(readGuestDiaryResult(storage), null);
  saveGuestDiaryResult({ imagePath: "/tmp/plate.jpg", recognition }, storage);
  assert.equal(storage.getItem(GUEST_DIARY_KEY)?.includes("Гречка"), true);
  assert.equal(stageGuestDiaryForToday(storage, "2026-12-01"), true);
  assert.equal(readGuestDiaryResult(storage), null);
  const draft = getPendingConfirmDraft("2026-12-01");
  assert.equal(draft?.result.recognition.dishName, "Гречка");
  assert.equal(draft?.result.imagePath, "/tmp/plate.jpg");
  assert.equal(stageGuestDiaryForToday(storage, "2026-12-01"), false);
});
