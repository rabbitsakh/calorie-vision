import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  capturePageDeepLink,
  deepLinkNavigation,
  homeRedirectForQuery,
  hrefWithoutDeepLinkParams,
  parseAppDeepLink,
  parseShortcutWaterMl,
  peekPendingDeepLink,
  takePendingDeepLink,
} from "./deep-links.ts";

function memory() {
  const bag = new Map<string, string>();
  return {
    getItem: (key: string) => bag.get(key) ?? null,
    setItem: (key: string, value: string) => {
      bag.set(key, value);
    },
    removeItem: (key: string) => {
      bag.delete(key);
    },
  };
}

test("три ярлыка разбираются, meal не ломается, чужой query пустой", () => {
  assert.deepEqual(parseAppDeepLink("https://calorievision.ru/ration/?add=photo"), {
    kind: "photo",
  });
  assert.deepEqual(parseAppDeepLink("/ration/?add=water&ml=250"), { kind: "water", ml: 250 });
  assert.deepEqual(parseAppDeepLink("/?add=water&ml=250"), { kind: "water", ml: 250 });
  assert.deepEqual(parseAppDeepLink("/workouts/?start=1"), { kind: "workout-start" });
  assert.deepEqual(parseAppDeepLink("/ration/?meal=BREAKFAST"), {
    kind: "photo",
    mealType: "BREAKFAST",
  });
  assert.deepEqual(parseAppDeepLink("/ration/?add=photo&meal=LUNCH&date=2026-12-02"), {
    kind: "photo",
    mealType: "LUNCH",
  });
  assert.equal(parseAppDeepLink("/ration/?date=2026-12-02"), null);
  assert.equal(parseAppDeepLink("/stats/?add=photo"), null);
  assert.equal(parseShortcutWaterMl("нет"), 250);
  assert.equal(parseShortcutWaterMl("9000"), 250);
  assert.equal(parseShortcutWaterMl("180"), 180);
});

test("после ярлыка в адресе не остаётся add, meal и start, date остаётся", () => {
  assert.equal(
    hrefWithoutDeepLinkParams("/ration/?add=water&ml=250&date=2026-12-02"),
    "/ration/?date=2026-12-02",
  );
  assert.equal(hrefWithoutDeepLinkParams("/ration/?meal=DINNER"), "/ration/");
  assert.equal(hrefWithoutDeepLinkParams("/workouts/?start=1"), "/workouts/");
});

test("главная с сессией сохраняет воду и уводит тренировку в зал", () => {
  assert.equal(homeRedirectForQuery({ add: "water", ml: "250" }), "/ration/?add=water&ml=250");
  assert.equal(homeRedirectForQuery({ start: "1" }), "/workouts/?start=1");
  assert.equal(homeRedirectForQuery({ ref: "abc" }), "/ration/?ref=abc");
  assert.equal(homeRedirectForQuery({}), "/ration/");
});

test("действие выполняется на своём экране и не зацикливает new=1", () => {
  assert.deepEqual(deepLinkNavigation({ kind: "water", ml: 250 }, "/ration"), {
    type: "water",
    ml: 250,
  });
  assert.deepEqual(deepLinkNavigation({ kind: "photo", mealType: "SNACK" }, "/ration/"), {
    type: "photo",
    mealType: "SNACK",
  });
  assert.deepEqual(deepLinkNavigation({ kind: "workout-start" }, "/workouts"), {
    type: "navigate",
    href: "/workouts/?new=1",
  });
  assert.equal(deepLinkNavigation({ kind: "workout-start" }, "/workouts").href.includes("start="), false);
  assert.deepEqual(deepLinkNavigation({ kind: "water", ml: 250 }, "/workouts"), {
    type: "navigate",
    href: "/ration/?add=water&ml=250",
  });
});

test("действие живёт до входа и протухает", () => {
  const store = memory();
  const now = 1_000_000;
  assert.equal(capturePageDeepLink("/ration/?add=photo", store, now), "/ration/");
  assert.deepEqual(peekPendingDeepLink(store, now + 1000), { kind: "photo" });
  assert.deepEqual(takePendingDeepLink(store, now + 1000), { kind: "photo" });
  assert.equal(peekPendingDeepLink(store, now + 1000), null);

  capturePageDeepLink("/ration/?add=water&ml=250", store, now);
  assert.equal(peekPendingDeepLink(store, now + 31 * 60 * 1000), null);
});

test("manifest.json содержит три ярлыка", () => {
  const manifest = JSON.parse(readFileSync("public/manifest.json", "utf8")) as {
    shortcuts: Array<{ name: string; url: string }>;
  };
  assert.deepEqual(
    manifest.shortcuts.map((item) => [item.name, item.url]),
    [
      ["Фото еды", "/ration/?add=photo"],
      ["+250 мл", "/ration/?add=water&ml=250"],
      ["Начать тренировку", "/workouts/?start=1"],
    ],
  );
});
