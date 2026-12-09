import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { MascotOutfitId } from "./mascot-skin.ts";
import { holidayEarnUpdates, holidayIdsForDate } from "./holiday-outfits.ts";
import {
  buildWardrobeView,
  emptyWardrobeFacts,
  evaluateOutfits,
  localDateKey,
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

  test("праздник считается по часовому поясу, выдача только с едой и один раз", () => {
    const march = new Date("2026-03-07T15:30:00Z");
    assert.equal(localDateKey(march, MOSCOW), "2026-03-07");
    assert.equal(localDateKey(march, SAKHALIN), "2026-03-08");
    assert.deepEqual(holidayIdsForDate(localDateKey(march, MOSCOW), null), []);
    assert.deepEqual(holidayIdsForDate(localDateKey(march, SAKHALIN), null), ["march8"]);

    const newYearEve = new Date("2026-12-30T21:30:00Z");
    assert.equal(localDateKey(newYearEve, MOSCOW), "2026-12-31");
    assert.equal(localDateKey(newYearEve, "Europe/London"), "2026-12-30");
    assert.deepEqual(holidayIdsForDate("2026-12-31", null), ["newyear"]);
    assert.deepEqual(holidayIdsForDate("2027-01-01", null), ["newyear"]);
    assert.deepEqual(holidayIdsForDate("2026-12-30", null), []);
    assert.deepEqual(holidayIdsForDate("2027-01-02", null), []);

    const feb = new Date("2026-02-22T21:30:00Z");
    assert.equal(localDateKey(feb, MOSCOW), "2026-02-23");
    assert.equal(localDateKey(feb, "Europe/London"), "2026-02-22");
    assert.deepEqual(holidayIdsForDate(localDateKey(feb, MOSCOW), null), ["feb23"]);
    assert.deepEqual(holidayIdsForDate(localDateKey(feb, "Europe/London"), null), []);

    const halloween = new Date("2026-10-30T21:30:00Z");
    assert.equal(localDateKey(halloween, MOSCOW), "2026-10-31");
    assert.equal(localDateKey(halloween, "Europe/London"), "2026-10-30");
    assert.deepEqual(holidayIdsForDate("2026-10-31", null), ["halloween"]);
    assert.deepEqual(holidayIdsForDate("2026-10-30", null), []);

    assert.deepEqual(holidayIdsForDate("2027-02-28", "02-29"), ["birthday"]);
    assert.deepEqual(holidayIdsForDate("2027-02-27", "02-29"), []);
    assert.deepEqual(holidayIdsForDate("2028-02-29", "02-29"), ["birthday"]);
    assert.deepEqual(holidayIdsForDate("2028-02-28", "02-29"), []);
    assert.deepEqual(holidayIdsForDate("2026-03-08", null), ["march8"]);
    assert.deepEqual(holidayIdsForDate("2026-03-08", "03-08"), ["march8", "birthday"]);
    assert.deepEqual(holidayIdsForDate("2026-06-15", null), []);

    const earned = { march8: "2024-03-08" };
    assert.deepEqual(
      holidayEarnUpdates({ today: "2026-03-08", birthday: null, hasMealOnDate: false, earned }),
      {},
    );
    assert.deepEqual(
      holidayEarnUpdates({ today: "2026-03-08", birthday: null, hasMealOnDate: true, earned }),
      {},
    );
    assert.deepEqual(
      holidayEarnUpdates({ today: "2026-03-08", birthday: "03-08", hasMealOnDate: true, earned }),
      { birthday: "2026-03-08" },
    );
    assert.deepEqual(
      holidayEarnUpdates({
        today: "2026-03-08",
        birthday: "03-08",
        birthdayChangedOn: "2026-03-08",
        hasMealOnDate: true,
        earned,
      }),
      {},
    );
    assert.deepEqual(
      holidayEarnUpdates({
        today: "2026-03-08",
        birthday: "03-08",
        hasMealOnDate: true,
        earned: { ...earned, birthday: "2026-03-08" },
      }),
      {},
    );
  });

  test("закрытая праздничная вещь объясняет, как её получить, и не надевается сама", () => {
    const view = buildWardrobeView({
      facts: facts({ earned: { dedmoroz: "2025-12-24", newyear: "2025-01-01" } }),
      now: new Date("2026-12-31T09:00:00Z"),
      equipped: "auto",
      seenIds: new Set(),
    });
    assert.equal(view.autoSkin, "default");
    const newyear = view.items.find((item) => item.id === "newyear");
    const march8 = view.items.find((item) => item.id === "march8");
    const birthday = view.items.find((item) => item.id === "birthday");
    assert.equal(newyear?.owned, true);
    assert.equal(newyear?.group, "holiday");
    assert.equal(newyear?.earnedAt, "2025-01-01");
    assert.equal(march8?.owned, false);
    assert.equal(march8?.hint, "Запишите еду 8 марта");
    assert.equal(birthday?.owned, false);
    assert.match(birthday?.hint ?? "", /день рождения/);
    assert.equal(view.items.find((item) => item.id === "dedmoroz")?.owned, true);
  });
});
