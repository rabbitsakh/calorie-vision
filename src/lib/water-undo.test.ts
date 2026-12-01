import assert from "node:assert/strict";
import test from "node:test";
import {
  planWaterUndo,
  waterCacheAfterUndo,
  waterTotalAfterRemove,
  waterUndoLabel,
} from "./water-undo.ts";

test("отмена онлайн-записи и записи из очереди", () => {
  assert.deepEqual(planWaterUndo({ serverId: "srv-1", draftId: null }), { kind: "server", id: "srv-1" });
  assert.deepEqual(planWaterUndo({ serverId: null, draftId: "draft-1" }), { kind: "queue", id: "draft-1" });
  assert.equal(planWaterUndo({ draftId: "draft-1", serverId: "srv-1" }).kind, "queue");
  assert.equal(planWaterUndo({}), null);
  assert.equal(waterUndoLabel(250), "+250 мл · Отменить");
});

test("после отмены сумма воды уменьшается на этот стакан", () => {
  const entries = [
    { id: "a", ml: 250 },
    { id: "b", ml: 200 },
  ];
  assert.equal(waterTotalAfterRemove(entries, "a"), 200);
  assert.equal(waterCacheAfterUndo({ kind: "server", previousTotal: 450, ml: 250, serverTotal: 200 }), 200);
  assert.equal(waterCacheAfterUndo({ kind: "queue", previousTotal: 450, ml: 250 }), 200);
  assert.equal(waterCacheAfterUndo({ kind: "queue", previousTotal: 100, ml: 250 }), 0);
});
