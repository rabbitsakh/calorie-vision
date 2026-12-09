import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  SHELL_CACHE_LIMIT,
  STATIC_CACHE_LIMIT,
  SW_LAUNCH_WINDOW_MS,
  SW_RELOAD_GUARD_MS,
  SW_SKIP_WAITING_TYPE,
  classifySwSurface,
  decideSwUpdate,
  hasUserActivation,
  isAndroidWebViewUa,
  shouldBootServiceWorker,
  wasSwReloadRecent,
} from "./register-service-worker.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const swSource = readFileSync(resolve(root, "public/sw.js"), "utf8");
const subscribeSource = readFileSync(resolve(root, "src/lib/push-subscribe.ts"), "utf8");
const layoutSource = readFileSync(resolve(root, "src/app/layout.tsx"), "utf8");

test("веб и iOS применяют уже ожидающий воркер только в начале запуска", () => {
  const fresh = {
    hasWaiting: true,
    pageAgeMs: 400,
    userInteracted: false,
    reloadedRecently: false,
    visible: true,
  };
  assert.equal(decideSwUpdate({ surface: "web", ...fresh }), "apply-on-launch");
  assert.equal(decideSwUpdate({ surface: "ios-safari", ...fresh }), "apply-on-launch");
  assert.equal(decideSwUpdate({ surface: "ios-pwa", ...fresh }), "apply-on-launch");
});

test("посреди сессии и после касания вкладка не перехватывается", () => {
  const base = {
    surface: "ios-pwa" as const,
    hasWaiting: true,
    pageAgeMs: 500,
    userInteracted: false,
    reloadedRecently: false,
    visible: true,
  };
  assert.equal(decideSwUpdate({ ...base, userInteracted: true }), "leave-waiting");
  assert.equal(
    decideSwUpdate({ ...base, pageAgeMs: SW_LAUNCH_WINDOW_MS + 1 }),
    "leave-waiting",
  );
  assert.equal(decideSwUpdate({ ...base, visible: false }), "leave-waiting");
  assert.equal(decideSwUpdate({ ...base, reloadedRecently: true }), "leave-waiting");
  assert.equal(decideSwUpdate({ ...base, hasWaiting: false }), "register");
});

test("Android WebView не перезагружает открытую вкладку", () => {
  assert.equal(
    decideSwUpdate({
      surface: "android-apk",
      hasWaiting: true,
      pageAgeMs: 100,
      userInteracted: false,
      reloadedRecently: false,
      visible: true,
    }),
    "leave-waiting",
  );
});

test("поверхности: ярлык iOS, вкладка Safari, WebView APK", () => {
  assert.equal(
    classifySwSurface({ apk: false, androidWebView: false, ios: true, standalone: true }),
    "ios-pwa",
  );
  assert.equal(
    classifySwSurface({ apk: false, androidWebView: false, ios: true, standalone: false }),
    "ios-safari",
  );
  assert.equal(
    classifySwSurface({ apk: true, androidWebView: false, ios: false, standalone: false }),
    "android-apk",
  );
  assert.equal(
    classifySwSurface({
      apk: false,
      androidWebView: true,
      ios: false,
      standalone: false,
    }),
    "android-apk",
  );
  assert.equal(
    classifySwSurface({ apk: false, androidWebView: false, ios: false, standalone: false }),
    "web",
  );
});

test("User-Agent WebView и обычный Chrome различаются", () => {
  assert.equal(
    isAndroidWebViewUa(
      "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36",
    ),
    true,
  );
  assert.equal(
    isAndroidWebViewUa(
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36",
    ),
    false,
  );
});

test("автозапуск только в бою и не в webdriver", () => {
  assert.equal(
    shouldBootServiceWorker({ production: true, hasApi: true, webdriver: false }),
    true,
  );
  assert.equal(
    shouldBootServiceWorker({ production: false, hasApi: true, webdriver: false }),
    false,
  );
  assert.equal(
    shouldBootServiceWorker({ production: true, hasApi: true, webdriver: true }),
    false,
  );
  assert.equal(
    shouldBootServiceWorker({ production: true, hasApi: false, webdriver: false }),
    false,
  );
});

test("касание до нашего слушателя тоже считается началом работы", () => {
  assert.equal(hasUserActivation({ hasBeenActive: true }, false), true);
  assert.equal(hasUserActivation(null, true), true);
  assert.equal(hasUserActivation({ hasBeenActive: false }, false), false);
  assert.equal(hasUserActivation(undefined, false), false);
});

test("сторож перезагрузки не даёт зациклиться и забывается", () => {
  const now = 1_000_000;
  assert.equal(wasSwReloadRecent(null, now, SW_RELOAD_GUARD_MS), false);
  assert.equal(wasSwReloadRecent("нет", now, SW_RELOAD_GUARD_MS), false);
  assert.equal(wasSwReloadRecent(String(now - 1_000), now, SW_RELOAD_GUARD_MS), true);
  assert.equal(
    wasSwReloadRecent(String(now - SW_RELOAD_GUARD_MS - 1), now, SW_RELOAD_GUARD_MS),
    false,
  );
});

test("sw.js не забирает открытую вкладку и чистит кэш", () => {
  assert.equal(swSource.includes("clients.claim("), false);
  const skipCalls = swSource.match(/skipWaiting\s*\(/g) ?? [];
  assert.equal(skipCalls.length, 1);
  const skipAt = swSource.indexOf("skipWaiting(");
  assert.match(swSource.slice(Math.max(0, skipAt - 180), skipAt), new RegExp(SW_SKIP_WAITING_TYPE));
  assert.match(swSource, /cv-shell-v13/);
  assert.match(swSource, /cv-static-v13/);
  assert.equal(swSource.includes("cv-static-v12"), false);
  assert.match(swSource, new RegExp(`STATIC_CACHE_LIMIT = ${STATIC_CACHE_LIMIT}`));
  assert.match(swSource, new RegExp(`SHELL_CACHE_LIMIT = ${SHELL_CACHE_LIMIT}`));
  assert.match(swSource, /function trimCache/);
  assert.match(swSource, /\/ration"/);
  assert.match(swSource, /\/wardrobe"/);
  assert.match(swSource, /brand-mark\.webp/);
  assert.match(swSource, /\/collection"/);
  assert.match(swSource, /addEventListener\("push"/);
  assert.match(swSource, /addEventListener\("notificationclick"/);
  assert.match(swSource, /cv-rest-clear/);
  assert.equal(swSource.includes("/mascot/art/"), false);
  assert.equal(swSource.includes("stage-fit"), false);
});

test("подписка на пуш идёт через общий регистратор", () => {
  assert.match(subscribeSource, /ensureServiceWorkerRegistration/);
  assert.equal(subscribeSource.includes("serviceWorker.register"), false);
});

test("регистратор подключён в корневом layout", () => {
  assert.match(layoutSource, /ServiceWorkerRegistrar/);
});
