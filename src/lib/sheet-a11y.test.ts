import assert from "node:assert/strict";
import test from "node:test";
import { nextFocusIndex, sheetShouldCloseFromSwipe, sheetShouldDismiss } from "./sheet-a11y.ts";

test("лист: Escape и свайп вниз закрывают, фокус ходит по кругу", () => {
  assert.equal(sheetShouldDismiss("Escape", true), true);
  assert.equal(sheetShouldDismiss("Escape", false), false);
  assert.equal(sheetShouldDismiss("Enter", true), false);
  assert.equal(sheetShouldCloseFromSwipe(73), true);
  assert.equal(sheetShouldCloseFromSwipe(72), false);
  assert.equal(sheetShouldCloseFromSwipe(-40), false);
  assert.equal(nextFocusIndex(0, 3, false), 1);
  assert.equal(nextFocusIndex(2, 3, false), 0);
  assert.equal(nextFocusIndex(0, 3, true), 2);
  assert.equal(nextFocusIndex(-1, 3, false), 0);
  assert.equal(nextFocusIndex(-1, 3, true), 2);
  assert.equal(nextFocusIndex(0, 0, false), -1);
});
