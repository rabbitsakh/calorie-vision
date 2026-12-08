import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { mergeBirthday, observedBirthdayMonthDay, parseBirthday, readBirthday } from "./birthday.ts";

describe("birthday", () => {
  test("в uiPrefs хранится MM-DD, мусор отбрасывается", () => {
    assert.equal(parseBirthday("03-08"), "03-08");
    assert.equal(parseBirthday(" 02-29 "), "02-29");
    assert.equal(parseBirthday("12-31"), "12-31");
    assert.equal(parseBirthday("02-30"), null);
    assert.equal(parseBirthday("04-31"), null);
    assert.equal(parseBirthday("13-01"), null);
    assert.equal(parseBirthday("3-8"), null);
    assert.equal(parseBirthday(""), null);
    assert.equal(parseBirthday(308), null);
    assert.equal(readBirthday({ birthday: "08-03", wardrobe: { equipped: "auto" } }), "08-03");
    assert.equal(readBirthday({ birthday: "02-30" }), null);
    assert.equal(readBirthday(null), null);
  });

  test("29 февраля в невисокосный год отмечается 28 февраля", () => {
    assert.equal(observedBirthdayMonthDay("02-29", 2027), "02-28");
    assert.equal(observedBirthdayMonthDay("02-29", 2028), "02-29");
    assert.equal(observedBirthdayMonthDay("02-29", 1900), "02-28");
    assert.equal(observedBirthdayMonthDay("02-29", 2000), "02-29");
    assert.equal(observedBirthdayMonthDay("03-08", 2027), "03-08");
  });

  test("запись дня рождения не затирает гардероб", () => {
    const merged = mergeBirthday(
      { theme: "dark", wardrobe: { equipped: "chef", earned: { dedmoroz: "2025-12-24" } } },
      "02-29",
    );
    assert.equal(merged.birthday, "02-29");
    assert.equal(merged.theme, "dark");
    assert.deepEqual(merged.wardrobe, { equipped: "chef", earned: { dedmoroz: "2025-12-24" } });
    const cleared = mergeBirthday(merged, null);
    assert.equal("birthday" in cleared, false);
    assert.equal(cleared.theme, "dark");
  });
});
