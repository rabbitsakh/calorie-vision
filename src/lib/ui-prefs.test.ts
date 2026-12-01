import assert from "node:assert/strict";
import test from "node:test";
import {
  mergeUiPrefs,
  parseThemeChoice,
  readAutoSaveConfidentFromUiPrefs,
  readHapticsFromUiPrefs,
  readHideNumbersFromUiPrefs,
  readReduceMotionFromUiPrefs,
  readRevealAllFromUiPrefs,
  readThemeFromUiPrefs,
  reconcileBool,
  reconcileTheme,
  resolveTheme,
  themeBootSource,
  themeColorFor,
} from "./ui-prefs.ts";

test("выбор темы: только системная, светлая и тёмная", () => {
  assert.equal(parseThemeChoice("system"), "system");
  assert.equal(parseThemeChoice("light"), "light");
  assert.equal(parseThemeChoice("dark"), "dark");
  assert.equal(parseThemeChoice("Dim"), null);
  assert.equal(parseThemeChoice(""), null);
  assert.equal(resolveTheme("dark", false), "dark");
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");
  assert.equal(themeColorFor("dark"), "#14110f");
  assert.equal(themeColorFor("light"), "#fff7ef");
});

test("тема в профиле не стирает пресеты воды", () => {
  const merged = mergeUiPrefs({ waterPresetsMl: [600], theme: "light" }, { theme: "dark", haptics: false });
  assert.equal(merged.theme, "dark");
  assert.equal(merged.haptics, false);
  assert.deepEqual(merged.waterPresetsMl, [600]);
  assert.equal(readThemeFromUiPrefs(merged), "dark");
  assert.equal(readHapticsFromUiPrefs(merged), false);
  assert.equal(readReduceMotionFromUiPrefs(mergeUiPrefs(merged, { reduceMotion: true })), true);
  assert.equal(readAutoSaveConfidentFromUiPrefs(merged), false);
  const both = mergeUiPrefs(
    { ...merged, gamificationQuiet: true },
    { autoSaveConfident: true },
  );
  assert.equal(both.gamificationQuiet, true);
  assert.equal(both.autoSaveConfident, true);
  assert.equal(readAutoSaveConfidentFromUiPrefs(both), true);
  assert.equal(readThemeFromUiPrefs(null), null);
  assert.equal(readHapticsFromUiPrefs({}), null);

  const calm = mergeUiPrefs(
    { theme: "dark", haptics: true, reduceMotion: false, wardrobe: { equipped: "auto" }, autoSaveConfident: true, gamificationQuiet: false },
    { hideNumbers: true, revealAll: true, streakPauses: [{ start: "2026-06-02", end: "2026-06-04" }] },
  );
  assert.equal(calm.theme, "dark");
  assert.equal(calm.haptics, true);
  assert.equal(calm.reduceMotion, false);
  assert.equal(calm.autoSaveConfident, true);
  assert.equal(calm.gamificationQuiet, false);
  assert.deepEqual(calm.wardrobe, { equipped: "auto" });
  assert.equal(calm.hideNumbers, true);
  assert.equal(calm.revealAll, true);
  assert.equal(readHideNumbersFromUiPrefs(calm), true);
  assert.equal(readRevealAllFromUiPrefs(calm), true);
  assert.equal(readHideNumbersFromUiPrefs({ theme: "light" }), null);
  const kept = mergeUiPrefs(calm, { theme: "light" });
  assert.equal(kept.hideNumbers, true);
  assert.deepEqual(kept.streakPauses, [{ start: "2026-06-02", end: "2026-06-04" }]);
});

test("сервер не затирает локальный выбор пустым значением", () => {
  assert.equal(reconcileTheme("dark", null), "dark");
  assert.equal(reconcileTheme("dark", "light"), "light");
  assert.equal(reconcileTheme(null, null), "system");
  assert.equal(reconcileBool(false, null, true), false);
  assert.equal(reconcileBool(null, null, true), true);
  assert.equal(reconcileBool(true, false, true), false);
});

test("скрипт темы читает localStorage до отрисовки", () => {
  const source = themeBootSource();
  assert.match(source, /localStorage\.getItem\("cv-theme"\)/);
  assert.match(source, /data-theme/);
  assert.match(source, /prefers-color-scheme: dark/);
  assert.match(source, /cv-reduce-motion/);
  assert.match(source, /theme-color/);
});
