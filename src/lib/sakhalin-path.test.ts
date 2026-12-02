import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { COLLECTION_ITEMS } from "./collection-sets.ts";
import { SAKHALIN_STOPS, sakhalinProgress, stickersOnStop } from "./sakhalin-path.ts";

describe("путь по Сахалину", () => {
  test("пороги 1, 10, 30 и 60 и движение только вперёд", () => {
    const none = sakhalinProgress(0);
    assert.equal(none.reached.length, 0);
    assert.equal(none.current, null);
    assert.equal(none.line, "ещё 1 день до Южно-Сахалинска");

    const south = sakhalinProgress(1);
    assert.deepEqual(south.reached.map((stop) => stop.id), ["yuzhno"]);
    assert.equal(sakhalinProgress(9).reached.length, 1);

    const west = sakhalinProgress(10);
    assert.deepEqual(west.reached.map((stop) => stop.id), ["yuzhno", "kholmsk"]);
    assert.equal(sakhalinProgress(22).line, "ещё 8 дней до Поронайска");
    assert.equal(sakhalinProgress(29).reached.length, 2);

    const mid = sakhalinProgress(30);
    assert.equal(mid.reached.length, 3);
    assert.equal(mid.current?.city, "Поронайск");
    assert.equal(sakhalinProgress(59).next?.city, "Оха");

    const done = sakhalinProgress(60);
    assert.equal(done.reached.length, 4);
    assert.equal(done.next, null);
    assert.equal(done.line, "Оха · путь пройден");
  });

  test("наклейки только на уже достигнутых точках и ключи из набора", () => {
    const keys = new Set(COLLECTION_ITEMS.map((item) => item.key));
    for (const stop of SAKHALIN_STOPS) {
      for (const sticker of stop.stickers) assert.equal(keys.has(sticker), true, sticker);
    }
    const kholmsk = SAKHALIN_STOPS[1]!;
    assert.deepEqual(stickersOnStop(kholmsk, ["sakh_wave", "sakh_hill"]), ["sakh_wave"]);
    assert.deepEqual(stickersOnStop(kholmsk, []), []);
  });
});
