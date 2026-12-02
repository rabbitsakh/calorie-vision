import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { MascotOutfitId } from "./mascot-skin.ts";
import {
  emptyWardrobeFacts,
  evaluateOutfits,
  seasonWindow,
  type OutfitEval,
  type WardrobeFacts,
} from "./wardrobe-eligibility.ts";

const MOSCOW = "Europe/Moscow";
const SAKHALIN = "Asia/Sakhalin";

function facts(patch: Partial<WardrobeFacts> = {}): WardrobeFacts {
  return { ...emptyWardrobeFacts(MOSCOW), ...patch };
}

function row(rows: OutfitEval[], id: MascotOutfitId): OutfitEval {
  const found = rows.find((item) => item.id === id);
  assert.ok(found, id);
  return found;
}

describe("wardrobe-eligibility", () => {
  test("каждый значок выдаёт только свой наряд", () => {
    const pairs: Array<[MascotOutfitId, string]> = [
      ["sport", "gym_first"],
      ["swimmer", "water_7"],
      ["chef", "meals_50"],
      ["scientist", "week_on_target"],
      ["detective", "challenges_1"],
      ["hiker", "weight_10"],
      ["biker", "gym_10"],
      ["pajama", "streak_7"],
      ["hero", "streak_30"],
    ];
    const now = new Date("2026-06-15T09:00:00Z");
    for (const [id, badgeKey] of pairs) {
      const owned = evaluateOutfits(facts({ badgeKeys: [badgeKey] }), now);
      assert.equal(row(owned, id).owned, true, id);
      assert.equal(row(owned, id).progress.have, 1);
      for (const [other] of pairs) {
        if (other !== id) assert.equal(row(owned, other).owned, false, other);
      }
    }
    const none = evaluateOutfits(facts(), now);
    assert.equal(row(none, "sport").owned, false);
    assert.deepEqual(row(none, "sport").progress, { have: 0, need: 1 });
  });

  test("сундуки: 10 и 25", () => {
    const now = new Date("2026-06-15T09:00:00Z");
    const nine = evaluateOutfits(facts({ openedChests: 9 }), now);
    assert.equal(row(nine, "gardener").owned, false);
    assert.deepEqual(row(nine, "gardener").progress, { have: 9, need: 10 });
    assert.equal(row(nine, "artist").owned, false);
    const ten = evaluateOutfits(facts({ openedChests: 10 }), now);
    assert.equal(row(ten, "gardener").owned, true);
    assert.equal(row(ten, "artist").owned, false);
    assert.deepEqual(row(ten, "artist").progress, { have: 10, need: 25 });
    const full = evaluateOutfits(facts({ openedChests: 25 }), now);
    assert.equal(row(full, "gardener").owned, true);
    assert.equal(row(full, "artist").owned, true);
  });

  test("набор «Море»: 4 предмета и полный набор", () => {
    const now = new Date("2026-06-15T09:00:00Z");
    const three = evaluateOutfits(facts({ sakhalinBaseOwned: 3 }), now);
    assert.equal(row(three, "fisher").owned, false);
    assert.deepEqual(row(three, "fisher").progress, { have: 3, need: 4 });
    assert.equal(row(three, "sailor").owned, false);
    const four = evaluateOutfits(facts({ sakhalinBaseOwned: 4 }), now);
    assert.equal(row(four, "fisher").owned, true);
    assert.equal(row(four, "sailor").owned, false);
    assert.deepEqual(row(four, "sailor").progress, { have: 4, need: 8 });
    const eight = evaluateOutfits(facts({ sakhalinBaseOwned: 8 }), now);
    assert.equal(row(eight, "fisher").owned, true);
    assert.equal(row(eight, "sailor").owned, true);
  });

  test("Дед Мороз: границы 19.12, 20.12, 10.01 и 11.01", () => {
    const ready = facts({ dedmorozMealDays: 3 });
    assert.equal(row(evaluateOutfits(ready, new Date("2026-12-19T09:00:00Z")), "dedmoroz").owned, false);
    assert.equal(row(evaluateOutfits(ready, new Date("2026-12-20T09:00:00Z")), "dedmoroz").owned, true);
    assert.equal(row(evaluateOutfits(ready, new Date("2027-01-10T09:00:00Z")), "dedmoroz").owned, true);
    assert.equal(row(evaluateOutfits(ready, new Date("2027-01-11T09:00:00Z")), "dedmoroz").owned, false);
    assert.equal(seasonWindow("dedmoroz", "2026-12-20").start, "2026-12-20");
    assert.equal(seasonWindow("dedmoroz", "2026-12-20").end, "2027-01-10");
    assert.equal(seasonWindow("dedmoroz", "2027-01-10").start, "2026-12-20");
    assert.equal(seasonWindow("dedmoroz", "2026-12-19").active, false);
    assert.equal(seasonWindow("dedmoroz", "2026-12-19").returnsOn, "2026-12-20");
  });

  test("один и тот же миг: Сахалин уже 20 декабря, Москва ещё 19-е", () => {
    const instant = new Date("2026-12-19T18:30:00Z");
    const ready = { dedmorozMealDays: 3 };
    const moscow = evaluateOutfits(facts({ ...ready, timeZone: MOSCOW }), instant);
    const sakhalin = evaluateOutfits(facts({ ...ready, timeZone: SAKHALIN }), instant);
    assert.equal(row(moscow, "dedmoroz").owned, false);
    assert.equal(row(sakhalin, "dedmoroz").owned, true);
  });

  test("лыжи включают 29 февраля високосного года", () => {
    const ready = facts({ skierWorkouts: 5 });
    assert.equal(seasonWindow("skier", "2027-02-28").active, true);
    assert.equal(seasonWindow("skier", "2027-02-28").end, "2027-02-28");
    assert.equal(seasonWindow("skier", "2027-03-01").active, false);
    assert.equal(seasonWindow("skier", "2028-02-29").active, true);
    assert.equal(seasonWindow("skier", "2028-02-29").end, "2028-02-29");
    assert.equal(seasonWindow("skier", "2028-02-29").start, "2027-12-01");
    assert.equal(row(evaluateOutfits(ready, new Date("2028-02-29T09:00:00Z")), "skier").owned, true);
    assert.equal(row(evaluateOutfits(ready, new Date("2028-03-01T09:00:00Z")), "skier").owned, false);
    assert.equal(row(evaluateOutfits(facts({ skierWorkouts: 4 }), new Date("2028-02-29T09:00:00Z")), "skier").progress.have, 4);
  });

  test("дождевик: 1 сентября и 31 октября входят, рядом — нет", () => {
    assert.equal(seasonWindow("rain", "2026-08-31").active, false);
    assert.equal(seasonWindow("rain", "2026-09-01").active, true);
    assert.equal(seasonWindow("rain", "2026-10-31").active, true);
    assert.equal(seasonWindow("rain", "2026-11-01").active, false);
    assert.equal(seasonWindow("rain", "2026-11-01").returnsOn, "2027-09-01");
    const ready = facts({ rainWaterDays: 7 });
    assert.equal(row(evaluateOutfits(ready, new Date("2026-10-15T09:00:00Z")), "rain").owned, true);
    assert.deepEqual(row(evaluateOutfits(facts({ rainWaterDays: 6 }), new Date("2026-10-15T09:00:00Z")), "rain").progress, {
      have: 6,
      need: 7,
    });
    assert.equal(row(evaluateOutfits(ready, new Date("2026-11-02T09:00:00Z")), "rain").owned, false);
    assert.equal(row(evaluateOutfits(ready, new Date("2026-11-02T09:00:00Z")), "rain").progress.have, 0);
  });

  test("сезонный наряд, однажды полученный, остаётся вне окна", () => {
    const now = new Date("2026-07-01T09:00:00Z");
    const kept = evaluateOutfits(
      facts({ earned: { dedmoroz: "2025-12-24", skier: "2026-01-03", rain: "2025-10-02" } }),
      now,
    );
    assert.equal(row(kept, "dedmoroz").owned, true);
    assert.equal(row(kept, "skier").owned, true);
    assert.equal(row(kept, "rain").owned, true);
    assert.deepEqual(row(kept, "dedmoroz").progress, { have: 3, need: 3 });
    const fresh = evaluateOutfits(facts({ dedmorozMealDays: 3, skierWorkouts: 5, rainWaterDays: 7 }), now);
    assert.equal(row(fresh, "dedmoroz").owned, false);
    assert.equal(row(fresh, "skier").owned, false);
    assert.equal(row(fresh, "rain").owned, false);
  });
});
