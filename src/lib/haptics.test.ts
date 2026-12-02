import assert from "node:assert/strict";
import test from "node:test";
import { canPulseHaptic, detectHapticPlatform, shouldShowChestVibrationButton, triggerHaptic } from "./haptics.ts";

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

test("кнопка вибрации сундука видна на Android и скрыта на iOS", () => {
  assert.equal(shouldShowChestVibrationButton("Mozilla/5.0 (Linux; Android 14; Pixel 7)", false), true);
  assert.equal(shouldShowChestVibrationButton("Mozilla/5.0 (Linux; Android 14; Pixel 7)", true), true);
  assert.equal(shouldShowChestVibrationButton("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)", true), false);
  assert.equal(shouldShowChestVibrationButton("iPad", false), false);
  assert.equal(shouldShowChestVibrationButton("Macintosh", false), false);
  assert.equal(shouldShowChestVibrationButton("Macintosh", true), true);
});
