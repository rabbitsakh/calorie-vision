import assert from "node:assert/strict";
import test from "node:test";
import { formatKcalCount } from "./day-card.ts";
import { formatEnergyKcal } from "./energy-display.ts";

test("обёртка калорий совпадает с formatKcalCount", () => {
  assert.equal(formatEnergyKcal(1240), formatKcalCount(1240));
  assert.equal(formatEnergyKcal(0), "0");
});
