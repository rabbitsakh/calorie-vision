import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  growthCaption,
  growthStage,
  shownGrowthStage,
} from "./mascot-growth.ts";

describe("рост маскота", () => {
  test("границы 6, 7, 29 и 30", () => {
    assert.equal(growthStage(0), "sprout");
    assert.equal(growthStage(6), "sprout");
    assert.equal(growthStage(7), "bush");
    assert.equal(growthStage(29), "bush");
    assert.equal(growthStage(30), "tree");
    assert.equal(growthStage(31), "tree");
  });

  test("стадия не падает, если уже показана старше", () => {
    assert.equal(shownGrowthStage(0, "tree"), "tree");
    assert.equal(shownGrowthStage(6, "bush"), "bush");
    assert.equal(shownGrowthStage(30, "bush"), "tree");
    assert.equal(shownGrowthStage(7, null), "bush");
  });

  test("подпись кустика", () => {
    assert.equal(growthCaption(12, "bush"), "Кустик · 12 из 30 дней до деревца");
    assert.equal(growthCaption(3, "sprout"), "Росток · 3 из 7 дней до кустика");
    assert.equal(growthCaption(40, "tree"), "Деревце · 40 дней");
  });
});
