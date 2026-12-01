import assert from "node:assert/strict";
import { test } from "node:test";
import { pickNearestGoal, type NearestGoalCandidate } from "./nearest-goal.ts";

function goal(partial: NearestGoalCandidate): NearestGoalCandidate {
  return partial;
}

test("равное расстояние: выше прогресс, затем челлендж", () => {
  const byRatio = pickNearestGoal([
    goal({
      kind: "badge",
      key: "meals_50",
      title: "Полсотни",
      current: 1,
      target: 3,
      unit: "record",
      href: "/stats#my-path",
    }),
    goal({
      kind: "collection",
      key: "fruits",
      title: "Фрукты",
      current: 6,
      target: 8,
      unit: "item",
      href: "/collection",
    }),
  ]);
  assert.equal(byRatio?.key, "fruits");
  assert.equal(byRatio?.text, "Ещё 2 предмета до набора Фрукты");

  const byKind = pickNearestGoal([
    goal({
      kind: "collection",
      key: "sport",
      title: "Спорт",
      current: 0,
      target: 2,
      unit: "item",
      href: "/collection",
    }),
    goal({
      kind: "challenge",
      key: "gym_2",
      title: "Две тренировки",
      current: 0,
      target: 2,
      unit: "workout",
      href: "/stats#plan-week",
    }),
  ]);
  assert.equal(byKind?.kind, "challenge");
  assert.equal(byKind?.text, "2 тренировки до челленджа");
});

test("ближайшая цель — меньший остаток", () => {
  const picked = pickNearestGoal([
    goal({
      kind: "badge",
      key: "meals_50",
      title: "Полсотни",
      current: 47,
      target: 50,
      unit: "record",
      href: "/stats#my-path",
    }),
    goal({
      kind: "collection",
      key: "fruits",
      title: "Фрукты",
      current: 1,
      target: 8,
      unit: "item",
      href: "/collection",
    }),
    goal({
      kind: "challenge",
      key: "gym_3",
      title: "Три тренировки",
      current: 2,
      target: 3,
      unit: "workout",
      href: "/stats#plan-week",
    }),
  ]);
  assert.equal(picked?.key, "gym_3");
  assert.equal(picked?.text, "1 тренировка до челленджа");
});

test("всё собрано — пусто", () => {
  assert.equal(
    pickNearestGoal([
      goal({
        kind: "collection",
        key: "fruits",
        title: "Фрукты",
        current: 8,
        target: 8,
        unit: "item",
        href: "/collection",
      }),
      goal({
        kind: "badge",
        key: "meals_50",
        title: "Полсотни",
        current: 50,
        target: 50,
        unit: "record",
        href: "/stats#my-path",
      }),
    ]),
    null,
  );
});

test("нет данных — пусто", () => {
  assert.equal(pickNearestGoal(null), null);
  assert.equal(pickNearestGoal([]), null);
});
