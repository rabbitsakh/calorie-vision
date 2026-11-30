import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { middleware } from "../middleware.ts";
import {
  NEXT_ACTION_REJECTION,
  hostnameFromHeader,
  isNextActionProbe,
  isPreviewPath,
  previewAccessFromHeaders,
  shouldHidePreviewPage,
} from "./preview-gate.ts";

function headersOf(record: Record<string, string>): { get(name: string): string | null } {
  const lower = new Map(Object.entries(record).map(([key, value]) => [key.toLowerCase(), value]));
  return { get: (name) => lower.get(name.toLowerCase()) ?? null };
}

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

test("nginx на 127.0.0.1 с Host calorievision.ru закрывает /dev", () => {
  const behindProxy = previewAccessFromHeaders(
    "production",
    headersOf({
      host: "calorievision.ru",
      "x-forwarded-for": "203.0.113.8, 127.0.0.1",
      "x-real-ip": "127.0.0.1",
    }),
  );
  assert.equal(behindProxy.host, "calorievision.ru");
  assert.equal(behindProxy.forwardedHost, null);
  assert.equal(shouldHidePreviewPage(behindProxy), true);
  assert.equal(isPreviewPath("/dev/chrome-preview/"), true);
  assert.equal(isPreviewPath("/dev/evening-summary-preview/"), true);

  const asNginx = previewAccessFromHeaders(
    "production",
    headersOf({
      host: "calorievision.ru",
      "x-forwarded-host": "calorievision.ru",
      "x-forwarded-for": "203.0.113.8",
      "x-real-ip": "127.0.0.1",
    }),
  );
  assert.equal(shouldHidePreviewPage(asNginx), true);
});

test("middleware закрывает /dev при Host calorievision.ru, даже если URL на 127.0.0.1", () => {
  const prev = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    const request = new NextRequest("http://127.0.0.1:3000/dev/chrome-preview/", {
      headers: {
        host: "calorievision.ru",
        "x-forwarded-for": "203.0.113.8, 127.0.0.1",
        "x-real-ip": "127.0.0.1",
        "x-forwarded-host": "calorievision.ru",
      },
    });
    const response = middleware(request);
    assert.match(response.headers.get("x-middleware-rewrite") ?? "", /\/__closed-preview\/?$/);
    assert.equal(response.headers.get("x-middleware-next"), null);

    const direct = new NextRequest("http://127.0.0.1:3000/dev/chrome-preview/", {
      headers: { host: "127.0.0.1:3000" },
    });
    const opened = middleware(direct);
    assert.equal(opened.headers.get("x-middleware-next"), "1");
    assert.equal(opened.headers.get("x-middleware-rewrite"), null);
  } finally {
    if (prev === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prev;
  }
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
