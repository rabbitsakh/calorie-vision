import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { COLLECTION_ITEMS } from "./collection-sets.ts";
import { SEA_STOPS, seaPathProgress, stickersOnStop } from "./sea-path.ts";

describe("морской путь", () => {
  test("пороги 1, 10, 30 и 60 и движение только вперёд", () => {
    const none = seaPathProgress(0);
    assert.equal(none.reached.length, 0);
    assert.equal(none.current, null);
    assert.equal(none.line, "ещё 1 день до Бухты");

    const bay = seaPathProgress(1);
    assert.deepEqual(bay.reached.map((stop) => stop.id), ["bay"]);
    assert.equal(seaPathProgress(9).reached.length, 1);

    const light = seaPathProgress(10);
    assert.deepEqual(light.reached.map((stop) => stop.id), ["bay", "lighthouse"]);
    assert.equal(seaPathProgress(22).line, "ещё 8 дней до Островов");
    assert.equal(seaPathProgress(29).reached.length, 2);

    const mid = seaPathProgress(30);
    assert.equal(mid.reached.length, 3);
    assert.equal(mid.current?.city, "Острова");
    assert.equal(seaPathProgress(59).next?.city, "Вулкан");

    const done = seaPathProgress(60);
    assert.equal(done.reached.length, 4);
    assert.equal(done.next, null);
    assert.equal(done.line, "Вулкан · путь пройден");
  });

  test("наклейки только на уже достигнутых точках и ключи из набора", () => {
    const keys = new Set(COLLECTION_ITEMS.map((item) => item.key));
    for (const stop of SEA_STOPS) {
      for (const sticker of stop.stickers) assert.equal(keys.has(sticker), true, sticker);
    }
    const lighthouse = SEA_STOPS[1]!;
    assert.deepEqual(stickersOnStop(lighthouse, ["sakh_wave", "sakh_hill"]), ["sakh_wave"]);
    assert.deepEqual(stickersOnStop(lighthouse, []), []);
  });
});
