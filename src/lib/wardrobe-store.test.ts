import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { mergeWardrobe, parseEquipped, readWardrobe } from "./wardrobe-store.ts";

describe("wardrobe-store", () => {
  test("слияние не теряет чужие ключи и чинит мусор", () => {
    const source = {
      theme: "dark",
      haptics: true,
      reduceMotion: false,
      gamificationQuiet: true,
      autoSaveConfident: false,
      waterPresetsMl: [200, 400],
      futureWave: { a: 1 },
      wardrobe: "строка",
    };
    assert.equal(readWardrobe(source).equipped, "auto");
    assert.deepEqual(readWardrobe(source).earned, {});
    assert.equal(readWardrobe({ wardrobe: ["sport"] }).equipped, "auto");
    assert.equal(readWardrobe({ wardrobe: { equipped: 5, earned: null } }).equipped, "auto");

    const merged = mergeWardrobe(source, {
      equipped: "chef",
      earned: { dedmoroz: "2026-12-24", sport: "2026-01-01", rain: "нет" },
    });
    assert.equal(merged.theme, "dark");
    assert.equal(merged.haptics, true);
    assert.equal(merged.reduceMotion, false);
    assert.equal(merged.gamificationQuiet, true);
    assert.equal(merged.autoSaveConfident, false);
    assert.deepEqual(merged.waterPresetsMl, [200, 400]);
    assert.deepEqual(merged.futureWave, { a: 1 });
    assert.deepEqual(merged.wardrobe, {
      equipped: "chef",
      earned: { dedmoroz: "2026-12-24" },
    });
  });

  test("сцена, стадия и секрет пишутся отдельно и не затирают чужое", () => {
    const merged = mergeWardrobe(
      { theme: "dark", wardrobe: { equipped: "auto", earned: {}, note: "keep" } },
      {
        equipped: "earlybird",
        earned: { earlybird: "2026-06-01", sport: "2026-01-01" },
        scene: "shore",
        growthStage: "fit2",
      },
    );
    assert.equal(merged.theme, "dark");
    assert.deepEqual(merged.wardrobe, {
      note: "keep",
      equipped: "earlybird",
      earned: { earlybird: "2026-06-01" },
      scene: "shore",
      growthStage: "fit2",
    });
    const back = mergeWardrobe(merged, {
      equipped: "default",
      earned: {},
      scene: "auto",
      growthStage: "fit1",
    });
    assert.deepEqual((back.wardrobe as { scene?: string; growthStage?: string; note?: string }), {
      note: "keep",
      equipped: "default",
      earned: {},
    });
  });

  test("праздничные id и старые сезонные earned читаются", () => {
    const read = readWardrobe({
      birthday: "03-08",
      wardrobe: {
        equipped: "birthday",
        earned: {
          dedmoroz: "2025-12-24",
          newyear: "2025-01-01",
          birthday: "2026-03-08",
          sport: "2026-01-01",
          rain: "нет",
        },
      },
    });
    assert.equal(read.equipped, "birthday");
    assert.deepEqual(read.earned, {
      dedmoroz: "2025-12-24",
      newyear: "2025-01-01",
      birthday: "2026-03-08",
    });
    assert.equal(parseEquipped("newyear"), "newyear");
    assert.equal(parseEquipped("halloween"), "halloween");
    assert.equal(parseEquipped("march8"), "march8");
    const merged = mergeWardrobe(
      { birthday: "02-29", theme: "dark", wardrobe: { equipped: "auto", earned: { skier: "2026-01-02" } } },
      {
        equipped: "feb23",
        earned: { feb23: "2026-02-23", skier: "2026-01-02", sport: "2026-06-01" },
        scene: "auto",
        growthStage: "fit1",
      },
    );
    assert.equal(merged.birthday, "02-29");
    assert.equal(merged.theme, "dark");
    assert.deepEqual((merged.wardrobe as { earned: Record<string, string> }).earned, {
      feb23: "2026-02-23",
      skier: "2026-01-02",
    });
  });

  test("неизвестный equipped становится auto", () => {
    assert.equal(parseEquipped("winter"), "auto");
    assert.equal(parseEquipped("nope"), "auto");
    assert.equal(parseEquipped(null), "auto");
    assert.equal(readWardrobe({ wardrobe: { equipped: "winter" } }).equipped, "auto");
    assert.equal(readWardrobe({ wardrobe: { equipped: "default" } }).equipped, "default");
    assert.equal(readWardrobe({ wardrobe: { equipped: "sport" } }).equipped, "sport");
    assert.equal(parseEquipped("auto"), "auto");
  });

  test("старые стадии куста и дерева читаются как телосложение", () => {
    assert.equal(readWardrobe({ wardrobe: { growthStage: "sprout" } }).growthStage, "fit1");
    assert.equal(readWardrobe({ wardrobe: { growthStage: "bush" } }).growthStage, "fit2");
    assert.equal(readWardrobe({ wardrobe: { growthStage: "tree" } }).growthStage, "fit3");
    const merged = mergeWardrobe(
      { wardrobe: { equipped: "auto", earned: {}, growthStage: "tree" } },
      { equipped: "auto", earned: {}, scene: "auto", growthStage: "fit3" },
    );
    assert.equal((merged.wardrobe as { growthStage?: string }).growthStage, "fit3");
  });
});
