import assert from "node:assert/strict";
import test from "node:test";
import {
  NEXT_ACTION_REJECTION,
  hostnameFromHeader,
  isNextActionProbe,
  isPreviewPath,
  shouldHidePreviewPage,
} from "./preview-gate.ts";

test("хост из заголовка без порта и без списка прокси", () => {
  assert.equal(hostnameFromHeader(null), null);
  assert.equal(hostnameFromHeader(""), null);
  assert.equal(hostnameFromHeader("calorievision.ru"), "calorievision.ru");
  assert.equal(hostnameFromHeader("CalorieVision.ru:443"), "calorievision.ru");
  assert.equal(hostnameFromHeader("127.0.0.1:3000"), "127.0.0.1");
  assert.equal(hostnameFromHeader("[::1]:3000"), "::1");
  assert.equal(hostnameFromHeader("calorievision.ru, evil.example"), "calorievision.ru");
});

test("в проде превью закрыто на публичном хосте и открыто на loopback", () => {
  assert.equal(
    shouldHidePreviewPage({
      nodeEnv: "development",
      host: "calorievision.ru",
      forwardedHost: "calorievision.ru",
    }),
    false,
  );
  assert.equal(
    shouldHidePreviewPage({
      nodeEnv: "production",
      host: "calorievision.ru",
      forwardedHost: "calorievision.ru",
    }),
    true,
  );
  assert.equal(
    shouldHidePreviewPage({
      nodeEnv: "production",
      host: "127.0.0.1:3000",
      forwardedHost: null,
    }),
    false,
  );
  assert.equal(
    shouldHidePreviewPage({
      nodeEnv: "production",
      host: "localhost:3000",
      forwardedHost: null,
    }),
    false,
  );
  assert.equal(
    shouldHidePreviewPage({
      nodeEnv: "production",
      host: "[::1]:3000",
      forwardedHost: null,
    }),
    false,
  );
  assert.equal(
    shouldHidePreviewPage({
      nodeEnv: "production",
      host: "127.0.0.1:3000",
      forwardedHost: "calorievision.ru",
    }),
    true,
  );
  assert.equal(
    shouldHidePreviewPage({
      nodeEnv: "production",
      host: "calorievision.ru",
      forwardedHost: "127.0.0.1",
    }),
    true,
  );
  assert.equal(
    shouldHidePreviewPage({
      nodeEnv: "production",
      host: null,
      forwardedHost: null,
    }),
    true,
  );
});

test("превью только у /dev и /e2e", () => {
  assert.equal(isPreviewPath("/dev"), true);
  assert.equal(isPreviewPath("/dev/"), true);
  assert.equal(isPreviewPath("/dev/chrome-preview/"), true);
  assert.equal(isPreviewPath("/e2e/food-confirm"), true);
  assert.equal(isPreviewPath("/e2e/food-confirm/"), true);
  assert.equal(isPreviewPath("/diary"), false);
  assert.equal(isPreviewPath("/device"), false);
  assert.equal(isPreviewPath("/e2e-extra"), false);
});

test("запрос с Next-Action отсекается ответом без 500", () => {
  assert.equal(isNextActionProbe(null), false);
  assert.equal(isNextActionProbe(""), true);
  assert.equal(isNextActionProbe("7f3a"), true);
  assert.equal(NEXT_ACTION_REJECTION.status, 404);
  assert.notEqual(NEXT_ACTION_REJECTION.status, 500);
  assert.match(NEXT_ACTION_REJECTION.headers["cache-control"], /no-store/);
});
