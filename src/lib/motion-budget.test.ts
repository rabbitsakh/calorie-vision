import assert from "node:assert/strict";
import test from "node:test";
import { chooseIdleMotion } from "./motion-budget.ts";

test("координатор движения: одна бесконечная анимация", () => {
  assert.equal(
    chooseIdleMotion({ reduced: false, mascotOnScreen: true, chestCeremony: false }),
    "mascot",
  );
  assert.equal(
    chooseIdleMotion({ reduced: false, mascotOnScreen: true, chestCeremony: true }),
    "chest",
  );
  assert.equal(
    chooseIdleMotion({ reduced: false, mascotOnScreen: false, chestCeremony: false }),
    "chest",
  );
  assert.equal(
    chooseIdleMotion({ reduced: true, mascotOnScreen: true, chestCeremony: true }),
    "none",
  );
});
