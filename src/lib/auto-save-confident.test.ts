import assert from "node:assert/strict";
import test from "node:test";
import { shouldAutoSaveConfident } from "./auto-save-confident.ts";

const ready = {
  enabled: true,
  tone: "high" as const,
  dishCount: 1,
  hasAllergen: false,
};

test("высокая уверенность сохраняется сразу только при включённой настройке", () => {
  assert.equal(shouldAutoSaveConfident(ready), true);
  assert.equal(shouldAutoSaveConfident({ ...ready, enabled: false }), false);
});

test("средняя и низкая уверенность, несколько блюд и аллерген не сохраняются сразу", () => {
  assert.equal(shouldAutoSaveConfident({ ...ready, tone: "medium" }), false);
  assert.equal(shouldAutoSaveConfident({ ...ready, tone: "low" }), false);
  assert.equal(shouldAutoSaveConfident({ ...ready, tone: null }), false);
  assert.equal(shouldAutoSaveConfident({ ...ready, dishCount: 2 }), false);
  assert.equal(shouldAutoSaveConfident({ ...ready, dishCount: 0 }), false);
  assert.equal(shouldAutoSaveConfident({ ...ready, hasAllergen: true }), false);
});
