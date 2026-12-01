import assert from "node:assert/strict";
import { test } from "node:test";
import { countAllOfflineDrafts } from "./offline-draft-count.ts";
import { enqueueFailedSave } from "./meal-draft-queue.ts";
import { enqueueWaterDraft } from "./water-draft-queue.ts";
import { markShoppingSyncDirty } from "./shopping-sync-draft.ts";
import { enqueueAssistantApply } from "./assistant-apply-queue.ts";
import { enqueueRewardsDraft } from "./rewards-draft-queue.ts";

function mockStorage() {
  const map = new Map<string, string>();
  const storage = {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
  Object.defineProperty(globalThis, "window", {
    value: {
      localStorage: storage,
      dispatchEvent() {
        return true;
      },
      addEventListener() {},
      removeEventListener() {},
    },
    configurable: true,
  });
  Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });
  map.clear();
  return map;
}

test("countAllOfflineDrafts sums meal, water, and shopping sync drafts", () => {
  mockStorage();
  assert.equal(countAllOfflineDrafts(), 0);
  enqueueFailedSave("2026-08-24", { date: "2026-08-24", dishName: "Каша", calories: 300 });
  enqueueWaterDraft("2026-08-24", 250);
  assert.equal(countAllOfflineDrafts(), 2);
  markShoppingSyncDirty();
  assert.equal(countAllOfflineDrafts(), 3);
  enqueueAssistantApply("meals", {
    kind: "meals",
    date: "2026-08-24",
    actions: { meals: [{ name: "Суп" }] },
  });
  assert.equal(countAllOfflineDrafts(), 4);
  enqueueRewardsDraft({ source: "quest", action: "mark", date: "2026-08-24" });
  assert.equal(countAllOfflineDrafts(), 5);
  const stored = localStorage.getItem("cv-outbox-v1") ?? "";
  assert.match(stored, /failed-save/);
  assert.match(stored, /failed-water/);
  assert.match(stored, /shopping-sync/);
  assert.match(stored, /"queue":"assistant"/);
  assert.match(stored, /"queue":"rewards"/);
});
