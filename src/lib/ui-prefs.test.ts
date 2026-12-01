import assert from "node:assert/strict";
import test from "node:test";
import {
  mergeUiPrefs,
  parseThemeChoice,
  readAutoSaveConfidentFromUiPrefs,
  readHapticsFromUiPrefs,
  readReduceMotionFromUiPrefs,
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
  assert.equal(themeColorFor("dark"), "#101816");
  assert.equal(themeColorFor("light"), "#f5f3ee");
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
