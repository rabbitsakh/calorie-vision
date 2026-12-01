import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CELEBRATION_PRIORITY,
  celebrationMode,
  mergeDayGoalHits,
  sortCelebrationKinds,
  type DayGoalHit,
} from "./celebration-priority.ts";

test("приоритет: вес раньше серии, чек-ин в конце и без полного экрана", () => {
  assert.deepEqual(sortCelebrationKinds(["checkin", "badge", "weight-target", "day-goals"]), [
    "weight-target",
    "badge",
    "day-goals",
    "checkin",
  ]);
  const checkin = CELEBRATION_PRIORITY.find((row) => row.kind === "checkin");
  assert.equal(checkin?.fullscreen, false);
  assert.equal(celebrationMode("day-opened", 0), "soft");
});

test("после двух полноэкранных сцена становится мягкой", () => {
  assert.equal(celebrationMode("day-goals", 0), "fullscreen");
  assert.equal(celebrationMode("day-goals", 1), "fullscreen");
  assert.equal(celebrationMode("chest", 2), "soft");
  assert.equal(celebrationMode("badge", 3), "soft");
});

test("цели дня в коротком окне сливаются в один список", () => {
  const hits: DayGoalHit[] = [
    { kind: "water", title: "Норма воды", at: 1_000 },
    { kind: "protein", title: "Белок в норме", at: 2_500 },
    { kind: "calories", title: "Цель по калориям", at: 4_000 },
  ];
  const scene = mergeDayGoalHits(hits, 4_000);
  assert.equal(scene?.merged, true);
  assert.equal(scene?.title, "Цели дня");
  assert.deepEqual(scene?.items, ["Вода", "Белок", "Калории"]);
});

test("цель вне окна не попадает в ту же сцену, одна цель не сливается", () => {
  const late = mergeDayGoalHits(
    [
      { kind: "water", title: "Вода", at: 0 },
      { kind: "protein", title: "Белок", at: 9_000 },
    ],
    4_000,
  );
  assert.equal(late?.merged, false);
  assert.deepEqual(late?.items, ["Вода"]);

  const single = mergeDayGoalHits([{ kind: "calories", title: "Цель по калориям", at: 10 }], 4_000);
  assert.equal(single?.merged, false);
  assert.equal(single?.title, "Цель по калориям");
});

test("повтор той же цели не двоит список", () => {
  const scene = mergeDayGoalHits(
    [
      { kind: "water", title: "Вода", at: 0 },
      { kind: "water", title: "Вода", at: 100 },
      { kind: "protein", title: "Белок", at: 200 },
    ],
    4_000,
  );
  assert.deepEqual(scene?.items, ["Вода", "Белок"]);
});
