import assert from "node:assert/strict";
import test from "node:test";
import { animationIsInfinite, infiniteMotionPaused } from "./infinite-motion.ts";

test("бесконечная анимация на паузе вне экрана, на скрытой вкладке и при reduced-motion", () => {
  assert.equal(infiniteMotionPaused({ reducedMotion: false, documentHidden: false, inView: true }), false);
  assert.equal(infiniteMotionPaused({ reducedMotion: true, documentHidden: false, inView: true }), true);
  assert.equal(infiniteMotionPaused({ reducedMotion: false, documentHidden: true, inView: true }), true);
  assert.equal(infiniteMotionPaused({ reducedMotion: false, documentHidden: false, inView: false }), true);
});

test("animationIsInfinite понимает список из нескольких анимаций", () => {
  assert.equal(animationIsInfinite("infinite"), true);
  assert.equal(animationIsInfinite("1, infinite"), true);
  assert.equal(animationIsInfinite("1"), false);
});
