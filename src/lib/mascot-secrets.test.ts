import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { COLLECTION_ITEMS } from "./collection-sets.ts";
import {
  MASCOT_OUTFIT_IDS,
  MASCOT_SKIN_IDS,
  SECRET_OUTFIT_IDS,
} from "./mascot-skin.ts";
import { REWARD_DEFS } from "./rewards.ts";
import {
  advancePetChain,
  cashierUnlocked,
  grantSecret,
  isEarlybirdInstant,
  secretItemViews,
} from "./mascot-secrets.ts";

const MOSCOW = "Europe/Moscow";

describe("секретные наряды", () => {
  test("4:59 нет, 5:00 и 5:59 есть, 6:00 нет", () => {
    assert.equal(isEarlybirdInstant(new Date("2026-06-15T01:59:00Z"), MOSCOW), false);
    assert.equal(isEarlybirdInstant(new Date("2026-06-15T02:00:00Z"), MOSCOW), true);
    assert.equal(isEarlybirdInstant(new Date("2026-06-15T02:59:00Z"), MOSCOW), true);
    assert.equal(isEarlybirdInstant(new Date("2026-06-15T03:00:00Z"), MOSCOW), false);
  });

  test("99 штрихкодов нет, 100 есть", () => {
    assert.equal(cashierUnlocked(99), false);
    assert.equal(cashierUnlocked(100), true);
    assert.equal(cashierUnlocked(101), true);
  });

  test("повтор выдачи не меняет дату", () => {
    const first = grantSecret({}, "beloved", "2026-06-01");
    assert.equal(first.added, true);
    assert.equal(first.earned.beloved, "2026-06-01");
    const again = grantSecret(first.earned, "beloved", "2026-06-02");
    assert.equal(again.added, false);
    assert.equal(again.earned.beloved, "2026-06-01");
    assert.equal(again.earned, first.earned);
  });

  test("десять поглаживаний с паузой не длиннее 2 с", () => {
    let chain = advancePetChain(null, 0);
    assert.equal(chain.ready, false);
    for (let i = 1; i < 9; i += 1) {
      chain = advancePetChain(chain.chain, chain.chain.lastAt + 2000);
      assert.equal(chain.ready, false);
    }
    chain = advancePetChain(chain.chain, chain.chain.lastAt + 2000);
    assert.equal(chain.chain.count, 10);
    assert.equal(chain.ready, true);
    const broken = advancePetChain(chain.chain, chain.chain.lastAt + 2001);
    assert.equal(broken.chain.count, 1);
    assert.equal(broken.ready, false);
  });

  test("закрытый секрет без названия и без условия", () => {
    const locked = secretItemViews({ earned: {}, seenIds: new Set() });
    assert.equal(locked.length, 3);
    for (const item of locked) {
      assert.equal(item.title, "?");
      assert.equal(item.found, null);
      assert.equal(item.owned, false);
    }
    const text = JSON.stringify(locked);
    assert.equal(text.includes("5:00"), false);
    assert.equal(text.includes("Ранняя"), false);
    const owned = secretItemViews({ earned: { earlybird: "2026-06-01" }, seenIds: new Set() });
    assert.equal(owned[0]?.title, "Ранняя пташка");
    assert.match(owned[0]?.found ?? "", /5:00/);
  });

  test("id не пересекаются с наградами, коллекцией и обычными нарядами", () => {
    const skins = new Set<string>(MASCOT_SKIN_IDS);
    const outfits = new Set<string>(MASCOT_OUTFIT_IDS);
    const rewards = new Set(REWARD_DEFS.map((def) => def.key));
    const collection = new Set(COLLECTION_ITEMS.map((item) => item.key));
    for (const id of SECRET_OUTFIT_IDS) {
      assert.equal(skins.has(id), false, id);
      assert.equal(outfits.has(id), false, id);
      assert.equal(rewards.has(id), false, id);
      assert.equal(collection.has(id), false, id);
      for (const stage of ["idle", "stage-bush/idle", "stage-tree/idle"]) {
        const file = join(process.cwd(), "public/mascot/art", id, `${stage}.webp`);
        assert.equal(existsSync(file), true, file);
      }
    }
  });
});
