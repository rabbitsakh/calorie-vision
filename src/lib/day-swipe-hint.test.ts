import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseDaySwipeHint,
  shouldShowDaySwipeHint,
  withUsageDay,
  type DaySwipeHintState,
} from "./day-swipe-hint.ts";

function openDays(count: number, seen = false): DaySwipeHintState {
  let state: DaySwipeHintState = { days: [], seen };
  for (let day = 1; day <= count; day += 1) {
    state = withUsageDay(state, `2026-12-${String(day).padStart(2, "0")}`);
  }
  return state;
}

test("подсказка после третьего разного дня и только один раз", () => {
  assert.equal(shouldShowDaySwipeHint(openDays(2)), false);
  assert.equal(shouldShowDaySwipeHint(openDays(3)), true);
  assert.equal(shouldShowDaySwipeHint(openDays(4)), true);
  assert.equal(shouldShowDaySwipeHint(openDays(3, true)), false);
});

test("повтор того же дня не приближает подсказку", () => {
  const once = withUsageDay({ days: [], seen: false }, "2026-12-01");
  const again = withUsageDay(once, "2026-12-01");
  assert.equal(again.days.length, 1);
  assert.equal(shouldShowDaySwipeHint(again), false);
});

test("битый localStorage читается как пустой", () => {
  assert.deepEqual(parseDaySwipeHint(null), { days: [], seen: false });
  assert.deepEqual(parseDaySwipeHint({ days: ["нет", "2026-12-02"], seen: 1 }), {
    days: ["2026-12-02"],
    seen: false,
  });
});
