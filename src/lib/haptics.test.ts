import assert from "node:assert/strict";
import test from "node:test";
import { canPulseHaptic, detectHapticPlatform, triggerHaptic } from "./haptics.ts";

test("выключенная вибрация не вызывает отклик", () => {
  let calls = 0;
  const vibrate = () => {
    calls += 1;
  };
  assert.equal(triggerHaptic({ enabled: false, userAgent: "Android", vibrate }), false);
  assert.equal(calls, 0);
  assert.equal(canPulseHaptic({ enabled: false, platform: "android" }), false);
});

test("отклик только на Android, iOS PWA молчит", () => {
  assert.equal(detectHapticPlatform("Mozilla Android 14"), "android");
  assert.equal(detectHapticPlatform("iPhone"), "ios");
  assert.equal(detectHapticPlatform("Macintosh"), "other");
  let calls = 0;
  const vibrate = () => {
    calls += 1;
  };
  assert.equal(triggerHaptic({ enabled: true, userAgent: "Android", vibrate }), true);
  assert.equal(calls, 1);
  assert.equal(triggerHaptic({ enabled: true, userAgent: "iPhone", vibrate }), false);
  assert.equal(triggerHaptic({ enabled: true, userAgent: "Macintosh", vibrate }), false);
  assert.equal(calls, 1);
});
