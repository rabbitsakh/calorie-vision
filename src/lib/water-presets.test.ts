import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_WATER_PRESETS_ML,
  mergeWaterPresetsIntoUiPrefs,
  promoteLastUsedPreset,
  validateWaterPresets,
  waterButtonAmounts,
} from "./water-presets.ts";

test("пресеты воды: границы, максимум 3 и дубликаты", () => {
  assert.deepEqual(validateWaterPresets([50, 600, 2000]), { ok: true, presets: [50, 600, 2000] });
  assert.equal(validateWaterPresets([49]).ok, false);
  assert.equal(validateWaterPresets([2001]).ok, false);
  assert.equal(validateWaterPresets([250.5]).ok, false);
  assert.equal(validateWaterPresets([100, 200, 300, 400]).ok, false);
  assert.equal(validateWaterPresets([250, 250]).ok, false);
  assert.deepEqual(validateWaterPresets([]), { ok: true, presets: [] });
  assert.equal(validateWaterPresets("250").ok, false);
});

test("без пресетов остаются прежние кнопки, последний объём первый", () => {
  assert.deepEqual(waterButtonAmounts(null), [...DEFAULT_WATER_PRESETS_ML]);
  assert.deepEqual(waterButtonAmounts([]), [...DEFAULT_WATER_PRESETS_ML]);
  assert.deepEqual(waterButtonAmounts([600, 250]), [600, 250]);
  assert.deepEqual(promoteLastUsedPreset([200, 350, 500], 500), [500, 200, 350]);
  assert.deepEqual(promoteLastUsedPreset([500, 200], 500), [500, 200]);
  assert.deepEqual(promoteLastUsedPreset([200, 350], 900), [200, 350]);
});

test("запись пресетов не стирает чужие ключи настроек", () => {
  const merged = mergeWaterPresetsIntoUiPrefs({ theme: "dark", waterPresetsMl: [200] }, [600]);
  assert.equal(merged.theme, "dark");
  assert.deepEqual(merged.waterPresetsMl, [600]);
  const cleared = mergeWaterPresetsIntoUiPrefs(merged, []);
  assert.equal("waterPresetsMl" in cleared, false);
  assert.equal(cleared.theme, "dark");
});
