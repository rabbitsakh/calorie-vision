import assert from "node:assert/strict";
import test from "node:test";
import { nextUndoDeadline } from "./undo-deadline.ts";

test("nextUndoDeadline берёт ближайшее будущее, прошедшие пропускает", () => {
  assert.equal(
    nextUndoDeadline(
      [{ expiresAt: 1_000 }, { expiresAt: 4_000 }, { expiresAt: 2_500 }],
      1_200,
    ),
    2_500,
  );
  assert.equal(nextUndoDeadline([{ expiresAt: 1_000 }], 1_000), null);
  assert.equal(nextUndoDeadline([], 10), null);
});
