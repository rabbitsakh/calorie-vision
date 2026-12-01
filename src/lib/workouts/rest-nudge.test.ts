import assert from "node:assert/strict";
import test from "node:test";
import { REST_NUDGE_SEC, shiftRestEndsAt } from "./rest-nudge.ts";

test("таймер отдыха двигается на 15 секунд в обе стороны", () => {
  const now = 10_000;
  const ends = now + 90_000;
  assert.equal(REST_NUDGE_SEC, 15);
  assert.equal(shiftRestEndsAt(ends, 15, now), ends + 15_000);
  assert.equal(shiftRestEndsAt(ends, -15, now), ends - 15_000);
  assert.equal(shiftRestEndsAt(now + 5_000, -15, now), now);
  assert.equal(shiftRestEndsAt(null, 15, now), now + 15_000);
});
