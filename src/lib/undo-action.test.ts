import assert from "node:assert/strict";
import test from "node:test";
import {
  UNDO_ACTION_MS,
  openUndo,
  replaceUndo,
  tickUndo,
  undoTargetsQueue,
} from "./undo-action.ts";

test("окно отмены закрывается через 5 секунд", () => {
  const ticket = openUndo({ label: "Порция", payload: { grams: 100 }, now: 1_000, id: "a" });
  assert.equal(ticket.expiresAt, 1_000 + UNDO_ACTION_MS);
  assert.equal(tickUndo(ticket, 1_000 + UNDO_ACTION_MS - 1)?.id, "a");
  assert.equal(tickUndo(ticket, 1_000 + UNDO_ACTION_MS), null);
});

test("повторная правка фиксирует прошлую и открывает новую отмену", () => {
  const first = openUndo({ label: "Порция", payload: { grams: 100 }, now: 0, id: "first" });
  const second = openUndo({ label: "Порция", payload: { grams: 150 }, now: 1_000, id: "second" });
  const step = replaceUndo(first, second, 1_000);
  assert.equal(step.commit?.payload.grams, 100);
  assert.equal(step.current.id, "second");
  assert.equal(step.current.payload.grams, 150);
  const expired = replaceUndo(first, second, UNDO_ACTION_MS);
  assert.equal(expired.commit, null);
});

test("офлайн-очередь отменяется снятием черновиков", () => {
  const online = openUndo({ label: "Перенос", payload: { id: "m1" }, now: 0 });
  const queued = openUndo({
    label: "Вчера",
    payload: { ids: [] },
    now: 0,
    offlineQueueIds: ["draft-1", "draft-2"],
  });
  assert.equal(undoTargetsQueue(online), false);
  assert.equal(undoTargetsQueue(queued), true);
  assert.deepEqual(queued.offlineQueueIds, ["draft-1", "draft-2"]);
});
