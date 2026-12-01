import assert from "node:assert/strict";
import test from "node:test";
import { filterFoodsByName, sortRecentFoods } from "./my-food.ts";

test("поиск недавнего по названию без учёта регистра", () => {
  const items = [
    { dishName: "Греческий йогурт", count: 4 },
    { dishName: "Овсянка", count: 2 },
    { name: "Йогурт питьевой", count: 1 },
  ];
  assert.deepEqual(
    filterFoodsByName(items, "  йогурт ").map((item) => item.dishName ?? item.name),
    ["Греческий йогурт", "Йогурт питьевой"],
  );
  assert.equal(filterFoodsByName(items, "   ").length, 3);
  assert.deepEqual(filterFoodsByName(items, "борщ"), []);
});

test("недавнее сортируется по времени, затем по частоте", () => {
  const sorted = sortRecentFoods([
    { dishName: "Омлет", count: 9, eatenAt: "2026-11-01T08:00:00.000Z" },
    { dishName: "Творог", count: 2, eatenAt: "2026-11-30T08:00:00.000Z" },
    { dishName: "Каша", count: 5, createdAt: "2026-11-30T07:00:00.000Z" },
    { dishName: "Яблоко", count: 1 },
  ]);
  assert.deepEqual(
    sorted.map((item) => item.dishName),
    ["Творог", "Каша", "Омлет", "Яблоко"],
  );
});
