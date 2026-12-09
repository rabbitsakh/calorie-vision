import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { mergeUiPrefs } from "./ui-prefs.ts";
import type { UiPrefsPatch } from "./ui-prefs-lock.ts";

/**
 * Та же сериализация, что даёт SELECT … FOR UPDATE: вторая правка видит результат первой.
 * Без лока параллельный снимок затирает wardrobe.earned.
 */
function createSerialPrefs(initial: unknown) {
  let json = initial;
  let chain = Promise.resolve();
  return {
    snapshot: () => json,
    update(mutate: (current: unknown) => UiPrefsPatch) {
      const run = chain.then(async () => {
        const current = structuredClone(json);
        await new Promise((resolve) => setTimeout(resolve, 8));
        const patch = mutate(current);
        if ("error" in patch) return patch;
        json = patch.next;
        return patch;
      });
      chain = run.then(
        () => undefined,
        () => undefined,
      );
      return run;
    },
  };
}

describe("uiPrefs под блокировкой", () => {
  test("тема и праздничная вещь не затирают друг друга", async () => {
    const db = createSerialPrefs({
      theme: "light",
      birthday: "03-08",
      wardrobe: { equipped: "auto", earned: { march8: "2026-03-08" } },
    });
    const [themePatch, grantPatch] = await Promise.all([
      db.update((current) => ({ next: mergeUiPrefs(current, { theme: "dark" }) })),
      db.update((current) => {
        const base =
          current && typeof current === "object" && !Array.isArray(current)
            ? { ...(current as Record<string, unknown>) }
            : {};
        const wardrobe =
          base.wardrobe && typeof base.wardrobe === "object" && !Array.isArray(base.wardrobe)
            ? { ...(base.wardrobe as Record<string, unknown>) }
            : {};
        const earned =
          wardrobe.earned && typeof wardrobe.earned === "object" && !Array.isArray(wardrobe.earned)
            ? { ...(wardrobe.earned as Record<string, unknown>) }
            : {};
        earned.birthday = "2026-03-08";
        return { next: { ...base, wardrobe: { ...wardrobe, earned } } };
      }),
    ]);
    assert.equal("error" in themePatch, false);
    assert.equal("error" in grantPatch, false);
    const saved = db.snapshot() as {
      theme: string;
      birthday: string;
      wardrobe: { earned: { march8: string; birthday: string } };
    };
    assert.equal(saved.theme, "dark");
    assert.equal(saved.birthday, "03-08");
    assert.equal(saved.wardrobe.earned.march8, "2026-03-08");
    assert.equal(saved.wardrobe.earned.birthday, "2026-03-08");
  });

  test("роуты настроек и паузы пишут через общий хелпер с FOR UPDATE", () => {
    const helper = readFileSync(new URL("./ui-prefs-lock.ts", import.meta.url), "utf8");
    const prefs = readFileSync(new URL("../app/api/ui-prefs/route.ts", import.meta.url), "utf8");
    const pause = readFileSync(new URL("../app/api/streak-pause/route.ts", import.meta.url), "utf8");
    assert.match(helper, /FOR UPDATE/);
    assert.match(prefs, /updateUserUiPrefs/);
    assert.match(pause, /updateUserUiPrefs/);
    assert.equal(prefs.includes("prisma.user.update"), false);
    assert.equal(pause.includes("prisma.user.update"), false);
  });
});
