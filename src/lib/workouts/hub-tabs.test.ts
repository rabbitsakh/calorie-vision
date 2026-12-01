import assert from "node:assert/strict";
import test from "node:test";
import { GYM_HUB_TABS, hubTabForTour } from "./hub-tabs.ts";

test("зал состоит из трёх разделов", () => {
  assert.deepEqual(
    GYM_HUB_TABS.map((tab) => tab.label),
    ["Сегодня", "История", "Программы"],
  );
});

test("диплинки туров открывают сегодня и программы", () => {
  assert.equal(hubTabForTour("muscles"), "today");
  assert.equal(hubTabForTour("programs"), "programs");
  assert.equal(hubTabForTour("coach"), "programs");
  assert.equal(hubTabForTour("assistant"), null);
  assert.equal(hubTabForTour(null), null);
});
