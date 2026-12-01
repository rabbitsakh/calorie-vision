import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatWorkoutMinutes, summarizeWorkoutPeriod } from "./period-summary.ts";

describe("summarizeWorkoutPeriod", () => {
  it("суммирует число, тоннаж и время", () => {
    const summary = summarizeWorkoutPeriod([
      { totalLoad: 1200, elapsedSec: 40 * 60 },
      { totalLoad: 800.4, elapsedSec: 25 * 60 },
    ]);
    assert.equal(summary.count, 2);
    assert.equal(summary.tonnage, 2000);
    assert.equal(summary.minutes, 65);
    assert.equal(formatWorkoutMinutes(summary.minutes), "1 ч 5 мин");
  });
});
