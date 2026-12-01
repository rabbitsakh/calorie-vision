import assert from "node:assert/strict";
import test from "node:test";
import { pickBanner } from "./banner-priority.ts";

test("показывается один баннер, очередь ждёт по приоритету", () => {
  assert.equal(
    pickBanner({
      offline: true,
      timezone: true,
      "pending-confirm": true,
      fasting: true,
      profile: true,
    }),
    "offline",
  );
  assert.equal(pickBanner({ timezone: true, profile: true, fasting: true }), "timezone");
  assert.equal(pickBanner({ "pending-confirm": true, fasting: true, profile: true }), "pending-confirm");
  assert.equal(pickBanner({ fasting: true, profile: true }), "fasting");
  assert.equal(pickBanner({ profile: true }), "profile");
  assert.equal(pickBanner({ offline: false, profile: true }), "profile");
  assert.equal(pickBanner({}), null);
});
