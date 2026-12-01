import assert from "node:assert/strict";
import test from "node:test";
import {
  prefsFromPushOffer,
  shouldOfferPushReminders,
  togglePushOffer,
} from "./push-offer.ts";

test("карточка после первой записи и не раньше", () => {
  assert.equal(shouldOfferPushReminders({ hasSavedMeal: false, dismissed: false }), false);
  assert.equal(shouldOfferPushReminders({ hasSavedMeal: true, dismissed: false }), true);
  assert.equal(shouldOfferPushReminders({ hasSavedMeal: true, dismissed: true }), false);
});

test("можно выбрать один или два вида", () => {
  assert.deepEqual(togglePushOffer(["lunch", "close_day"], "lunch"), ["close_day"]);
  assert.deepEqual(togglePushOffer(["lunch"], "lunch"), ["lunch"]);
  assert.deepEqual(togglePushOffer(["lunch", "close_day"], "lunch"), ["close_day"]);
  const two = ["lunch", "close_day"] as const;
  assert.deepEqual(togglePushOffer(two, "lunch"), ["close_day"]);
  assert.deepEqual(togglePushOffer(["close_day"], "lunch"), ["close_day", "lunch"]);
});

test("по умолчанию включены обед и закрытие дня, остальное выключено", () => {
  const prefs = prefsFromPushOffer(["lunch", "close_day"]);
  assert.equal(prefs.lunch?.enabled, true);
  assert.equal(prefs.checkin?.enabled, true);
  assert.equal(prefs.dinner?.enabled, false);
  assert.equal(prefs.streak?.enabled, false);
  assert.equal(prefs.breakfast?.enabled, false);
  const lunchOnly = prefsFromPushOffer(["lunch"]);
  assert.equal(lunchOnly.checkin?.enabled, false);
  assert.equal(lunchOnly.lunch?.enabled, true);
});
