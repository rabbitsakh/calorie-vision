import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { COLLECTION_ITEMS } from "./collection-sets.ts";
import {
  ART_RARITIES,
  CHEST_LAYERS,
  CHEST_SCENE_LAYERS,
  artRarity,
  chestArtPath,
  chestBgPath,
  chestBadgePath,
  itemArtPath,
  sleepChestPath,
} from "./chest-art.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");

function exists(publicPath: string) {
  const file = join(root, "public", publicPath.replace(/^\//, ""));
  assert.equal(statSync(file).isFile(), true, publicPath);
}

test("artRarity сводит три словаря к одному id", () => {
  assert.equal(artRarity("common"), "common");
  assert.equal(artRarity("rare"), "rare");
  assert.equal(artRarity("epic"), "epic");
  assert.equal(artRarity("gold"), "gold");
  assert.equal(artRarity("legendary"), "gold");
  assert.equal(artRarity("festive"), "gold");
  assert.equal(artRarity("nope"), "rare");
  assert.equal(artRarity(""), "rare");
});

test("пути слоёв, фона и значков лежат на диске", () => {
  for (const rarity of ART_RARITIES) {
    for (const layer of CHEST_LAYERS) exists(chestArtPath(rarity, layer));
    for (const kind of ["open", "rays", "floor", "card"] as const) exists(chestBgPath(kind, rarity));
    exists(chestBadgePath(`frame-${rarity}`));
    exists(chestBadgePath(`medal-${rarity}`));
  }
  assert.equal(CHEST_SCENE_LAYERS.length, 5);
  exists(sleepChestPath());
  for (const name of [
    "locked-sticker",
    "locked-cheer",
    "locked-frame",
    "group-sticker",
    "group-cheer",
    "group-frame",
    "dot-new",
    "check-worn",
    "lock-small",
  ]) {
    exists(chestBadgePath(name));
  }
});

test("у каждого предмета коллекции есть svg, и наоборот", () => {
  for (const item of COLLECTION_ITEMS) {
    const path = itemArtPath(item.key);
    assert.ok(path, item.key);
    exists(path);
  }
  assert.equal(itemArtPath("sticker_sprout"), null);
  const files = readdirSync(join(root, "public/chests/items")).filter((name) => name.endsWith(".svg"));
  const keys = new Set(COLLECTION_ITEMS.map((item) => item.key));
  assert.equal(files.length, COLLECTION_ITEMS.length);
  for (const file of files) {
    const key = file.replace(/\.svg$/, "");
    assert.equal(keys.has(key), true, file);
  }
});
