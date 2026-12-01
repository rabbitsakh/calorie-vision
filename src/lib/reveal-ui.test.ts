import assert from "node:assert/strict";
import test from "node:test";
import { isRevealVeteran, shouldReveal } from "./reveal-ui.ts";

const fresh = {
  daysWithEntries: 0,
  completedWorkouts: 0,
  collectionItems: 0,
  openedChests: 0,
  hasLeaf: false,
};

test("новичок видит дневник, но не зал, квесты и коллекцию", () => {
  assert.equal(isRevealVeteran(fresh), false);
  assert.deepEqual(shouldReveal(fresh), { gym: false, quests: false, wardrobe: false });
});

test("первая еда открывает зал, второй день и листок — квесты, листок — гардероб", () => {
  assert.deepEqual(shouldReveal({ ...fresh, daysWithEntries: 1 }), {
    gym: true,
    quests: false,
    wardrobe: false,
  });
  assert.equal(shouldReveal({ ...fresh, daysWithEntries: 2 }).quests, true);
  assert.equal(shouldReveal({ ...fresh, hasLeaf: true }).quests, true);
  assert.equal(shouldReveal({ ...fresh, hasLeaf: true }).wardrobe, true);
});

test("история, сундук и «показать всё» больше ничего не прячут", () => {
  assert.equal(isRevealVeteran({ ...fresh, daysWithEntries: 3 }), true);
  assert.deepEqual(shouldReveal({ ...fresh, daysWithEntries: 3 }), {
    gym: true,
    quests: true,
    wardrobe: true,
  });
  assert.equal(isRevealVeteran({ ...fresh, completedWorkouts: 1 }), true);
  assert.equal(isRevealVeteran({ ...fresh, collectionItems: 1 }), true);
  assert.equal(isRevealVeteran({ ...fresh, openedChests: 1 }), true);
  assert.deepEqual(shouldReveal({ ...fresh, revealAll: true }), {
    gym: true,
    quests: true,
    wardrobe: true,
  });
  assert.equal(shouldReveal({ ...fresh, revealedGym: true }).gym, true);
  assert.equal(shouldReveal({ ...fresh, revealedGym: true }).quests, false);
});
