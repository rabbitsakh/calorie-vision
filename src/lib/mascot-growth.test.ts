import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  growthCaption,
  growthPoints,
  growthStage,
  parseGrowthStage,
  shownGrowthStage,
} from "./mascot-growth.ts";

describe("рост телосложения", () => {
  test("пороги 0, 6, 7, 29, 30, 89 и 90", () => {
    assert.equal(growthStage(0), "fit1");
    assert.equal(growthStage(6), "fit1");
    assert.equal(growthStage(7), "fit2");
    assert.equal(growthStage(29), "fit2");
    assert.equal(growthStage(30), "fit3");
    assert.equal(growthStage(89), "fit3");
    assert.equal(growthStage(90), "fit4");
    assert.equal(growthStage(91), "fit4");
    assert.equal(growthStage(Number.NaN), "fit1");
    assert.equal(growthStage(-3), "fit1");
  });

  test("тренировки прибавляют очки, вес не участвует", () => {
    assert.equal(growthPoints(6, 0), 6);
    assert.equal(growthPoints(6, 1), 7);
    assert.equal(growthStage(growthPoints(6, 1)), "fit2");
    assert.equal(growthStage(growthPoints(20, 10)), "fit3");
    assert.equal(growthStage(growthPoints(30, 60)), "fit4");
    assert.equal(growthPoints(3.9, 1.2), 4);
  });

  test("старые sprout, bush и tree читаются как fit1, fit2 и fit3", () => {
    assert.equal(parseGrowthStage("sprout"), "fit1");
    assert.equal(parseGrowthStage("bush"), "fit2");
    assert.equal(parseGrowthStage("tree"), "fit3");
    assert.equal(parseGrowthStage("fit1"), "fit1");
    assert.equal(parseGrowthStage("fit4"), "fit4");
    assert.equal(parseGrowthStage("champ"), null);
    assert.equal(parseGrowthStage(1), null);
    assert.equal(shownGrowthStage(0, parseGrowthStage("tree")), "fit3");
    assert.equal(shownGrowthStage(0, parseGrowthStage("bush")), "fit2");
    assert.equal(shownGrowthStage(100, parseGrowthStage("sprout")), "fit4");
  });

  test("стадия не падает, если уже показана старше", () => {
    assert.equal(shownGrowthStage(0, "fit4"), "fit4");
    assert.equal(shownGrowthStage(6, "fit2"), "fit2");
    assert.equal(shownGrowthStage(29, "fit3"), "fit3");
    assert.equal(shownGrowthStage(90, "fit2"), "fit4");
    assert.equal(shownGrowthStage(7, null), "fit2");
    assert.equal(shownGrowthStage(growthPoints(0, 0), "fit3"), "fit3");
  });

  test("подпись: название, прогресс до следующей стадии и источник очков", () => {
    assert.equal(
      growthCaption(3, "fit1"),
      "Пухляш · 3 из 7 до следующей стадии · дни с записями и тренировки",
    );
    assert.equal(
      growthCaption(12, "fit2"),
      "Разминка · 12 из 30 до следующей стадии · дни с записями и тренировки",
    );
    assert.equal(
      growthCaption(40, "fit3"),
      "В форме · 40 из 90 до следующей стадии · дни с записями и тренировки",
    );
    assert.equal(growthCaption(100, "fit4"), "Атлет · 100 · дни с записями и тренировки");
  });
});
