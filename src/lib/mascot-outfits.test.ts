import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { badgeDef } from "./badges.ts";
import { baseItems, COLLECTION_ITEMS } from "./collection-sets.ts";
import { AUTO_WEAR_HINT, OUTFIT_DEFS, autoWearLabel } from "./mascot-outfits.ts";
import { MASCOT_OUTFIT_IDS, MASCOT_SKIN_IDS } from "./mascot-skin.ts";
import { REWARD_DEFS } from "./rewards.ts";

describe("mascot-outfits", () => {
  test("в каталоге 16 нарядов и у каждого есть idle.webp", () => {
    assert.equal(OUTFIT_DEFS.length, 16);
    assert.deepEqual(
      OUTFIT_DEFS.map((def) => def.id),
      [...MASCOT_OUTFIT_IDS],
    );
    for (const def of OUTFIT_DEFS) {
      const file = join(process.cwd(), "public/mascot/art", def.id, "idle.webp");
      assert.equal(existsSync(file), true, file);
      assert.deepEqual(def.poses, ["idle"]);
    }
  });

  test("id не пересекаются со старыми скинами, наградами и коллекцией", () => {
    const skins = new Set<string>(MASCOT_SKIN_IDS);
    const rewards = new Set(REWARD_DEFS.map((def) => def.key));
    const collection = new Set(COLLECTION_ITEMS.map((item) => item.key));
    for (const id of MASCOT_OUTFIT_IDS) {
      assert.equal(skins.has(id), false, id);
      assert.equal(rewards.has(id), false, id);
      assert.equal(collection.has(id), false, id);
    }
  });

  test("ключи значков есть, у набора «Море» 8 базовых предметов", () => {
    for (const def of OUTFIT_DEFS) {
      if (def.rule.kind !== "badge") continue;
      assert.ok(badgeDef(def.rule.badgeKey), `${def.id} → ${def.rule.badgeKey}`);
    }
    const sakhalin = baseItems("sakhalin");
    assert.equal(sakhalin.length, 8);
    assert.ok(sakhalin.every((item) => !item.seasonal && !item.completion));
    const sailor = OUTFIT_DEFS.find((def) => def.id === "sailor");
    const fisher = OUTFIT_DEFS.find((def) => def.id === "fisher");
    assert.equal(sailor?.rule.kind === "sakhalin" ? sailor.rule.need : 0, sakhalin.length);
    assert.equal(fisher?.rule.kind === "sakhalin" ? fisher.rule.need : 0, 4);
    assert.equal(fisher?.hint, "4 предмета набора «Море»");
    assert.equal(sailor?.hint, "Набор «Море» собран");
  });

  test("подпись авто: ситуация или сезон, без смены правил выдачи", () => {
    assert.equal(autoWearLabel("Соня", "Зима"), "Авто · сейчас Соня");
    assert.equal(autoWearLabel("  ", "Зима"), "Авто · Зима");
    assert.equal(autoWearLabel(null, "Новый год"), "Авто · Новый год");
    assert.match(AUTO_WEAR_HINT, /моменту дня/);
    assert.equal(OUTFIT_DEFS.find((def) => def.id === "pajama")?.title, "Соня");
  });
});
