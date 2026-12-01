import assert from "node:assert/strict";
import { test } from "node:test";
import { COLLECTION_ITEMS } from "./collection-sets.ts";
import {
  COLLECTION_SEASONS,
  activeSeason,
  describeSeason,
  seasonStateAt,
  seasonStateOn,
} from "./collection-seasons.ts";

test("зима каждый год с 1 декабря по конец февраля", () => {
  const before = seasonStateOn("2026-11-30");
  const start = seasonStateOn("2026-12-01");
  const end = seasonStateOn("2027-02-28");
  const after = seasonStateOn("2027-03-01");
  const leap = seasonStateOn("2028-02-29");
  const afterLeap = seasonStateOn("2028-03-01");
  assert.equal(before?.active, false);
  assert.equal(start?.active, true);
  assert.equal(start?.start, "2026-12-01");
  assert.equal(start?.end, "2027-02-28");
  assert.equal(end?.active, true);
  assert.equal(end?.daysLeft, 1);
  assert.equal(after?.active, false);
  assert.equal(leap?.active, true);
  assert.equal(leap?.end, "2028-02-29");
  assert.equal(afterLeap?.active, false);
  assert.equal(activeSeason("2026-12-15")?.key, "winter");
  assert.equal(activeSeason("2026-07-01"), null);
});

test("граница сезона зависит от часового пояса", () => {
  const instant = new Date("2026-11-30T13:30:00Z");
  assert.equal(seasonStateAt(instant, "UTC")?.active, false);
  assert.equal(seasonStateAt(instant, "Asia/Sakhalin")?.active, true);
  assert.equal(seasonStateAt(instant, "Asia/Sakhalin")?.start, "2026-12-01");
});

test("в сезоне ровно те предметы, что помечены seasonal", () => {
  const seasonal = COLLECTION_ITEMS.filter((item) => item.seasonal).map((item) => item.key);
  const configured = COLLECTION_SEASONS.flatMap((season) => [...season.itemKeys]);
  assert.deepEqual(configured.sort(), seasonal.sort());
});

test("текст сезона называет вещи и срок без давления", () => {
  const state = seasonStateOn("2026-12-01");
  assert.ok(state);
  const line = describeSeason(state!, ["Снег", "Варежка"]);
  assert.match(line, /Можно получить: Снег, Варежка/);
  assert.match(line, /Ещё \d+ дней/);
  assert.equal(/успей|скорее|не пропусти/i.test(line), false);
  const last = seasonStateOn("2027-02-28");
  assert.match(describeSeason(last!, ["Снег"]), /последний день/);
});
