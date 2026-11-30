/**
 * Единая регистрация сервис-воркера.
 *
 * Новая версия не забирает открытую вкладку посреди сессии.
 * На вебе и в iOS (Safari и ярлык на экране «Домой») уже скачанный воркер
 * включается один раз в начале следующего запуска — до первого касания.
 * В Android APK (WebView) вкладку не перезагружаем: пуш там локальный,
 * а новая версия воркера встаёт сама, когда процесс WebView закрыт.
 */

import { isApkWebView } from "@/lib/capacitor-resume";
import { withBasePath } from "@/lib/paths";
import { isLikelyIos, isStandalonePwa } from "@/lib/push-client";

/** Держать рядом с public/sw.js. */
export const STATIC_CACHE_LIMIT = 160;
export const SHELL_CACHE_LIMIT = 40;

export const SW_SKIP_WAITING_TYPE = "SKIP_WAITING";
export const SW_LAUNCH_WINDOW_MS = 8_000;
export const SW_RELOAD_GUARD_KEY = "cv-sw-applied-at";
export const SW_RELOAD_GUARD_MS = 30_000;
export const SW_UPDATE_CHECK_GAP_MS = 60_000;
const SW_ACTIVATE_TIMEOUT_MS = 2_500;

export type SwSurface = "web" | "ios-safari" | "ios-pwa" | "android-apk";

export type SwUpdateDecision = "register" | "leave-waiting" | "apply-on-launch";

export function isAndroidWebViewUa(userAgent: string): boolean {
  return /;\s*wv\)/i.test(userAgent) || /Capacitor/i.test(userAgent);
}

export function classifySwSurface(input: {
  apk: boolean;
  androidWebView: boolean;
  ios: boolean;
  standalone: boolean;
}): SwSurface {
  if (input.apk || input.androidWebView) return "android-apk";
  if (input.ios && input.standalone) return "ios-pwa";
  if (input.ios) return "ios-safari";
  return "web";
}

export function shouldBootServiceWorker(input: {
  production: boolean;
  hasApi: boolean;
  webdriver: boolean;
}): boolean {
  return input.production && input.hasApi && !input.webdriver;
}

export function hasUserActivation(
  activation: { hasBeenActive?: boolean } | null | undefined,
  listenerFired: boolean,
): boolean {
  return listenerFired || Boolean(activation?.hasBeenActive);
}

export function wasSwReloadRecent(stored: string | null, now: number, guardMs: number): boolean {
  if (!stored) return false;
  const ts = Number(stored);
  if (!Number.isFinite(ts)) return false;
  return now - ts >= 0 && now - ts < guardMs;
}

/**
 * Решить, можно ли включить уже ожидающий воркер на этом открытии.
 * Посреди работы и внутри APK — нельзя.
 */
export function decideSwUpdate(input: {
  surface: SwSurface;
  hasWaiting: boolean;
  pageAgeMs: number;
  userInteracted: boolean;
  reloadedRecently: boolean;
  visible: boolean;
}): SwUpdateDecision {
  if (!input.hasWaiting) return "register";
  if (input.surface === "android-apk") return "leave-waiting";
  if (input.userInteracted) return "leave-waiting";
  if (!input.visible) return "leave-waiting";
  if (input.reloadedRecently) return "leave-waiting";
  if (input.pageAgeMs > SW_LAUNCH_WINDOW_MS) return "leave-waiting";
  return "apply-on-launch";
}

export function swScriptUrl(): string {
  return withBasePath("/sw.js");
}

let interactionArmed = false;
let listenerFired = false;
let booted = false;
let applying = false;
let lastUpdateCheck = 0;

function armInteractionGuard(): void {
  if (interactionArmed || typeof window === "undefined") return;
  interactionArmed = true;
  const mark = () => {
    listenerFired = true;
    window.removeEventListener("pointerdown", mark, true);
    window.removeEventListener("keydown", mark, true);
    window.removeEventListener("touchstart", mark, true);
  };
  window.addEventListener("pointerdown", mark, { capture: true, passive: true });
  window.addEventListener("keydown", mark, { capture: true });
  window.addEventListener("touchstart", mark, { capture: true, passive: true });
}

if (typeof window !== "undefined") armInteractionGuard();

function userHasInteracted(): boolean {
  const activation = navigator.userActivation;
  return hasUserActivation(activation, listenerFired);
}

function readSurface(): SwSurface {
  return classifySwSurface({
    apk: isApkWebView(),
    androidWebView: isAndroidWebViewUa(navigator.userAgent || ""),
    ios: isLikelyIos(),
    standalone: isStandalonePwa(),
  });
}

function readReloadGuard(): string | null {
  try {
    return sessionStorage.getItem(SW_RELOAD_GUARD_KEY);
  } catch {
    return null;
  }
}

function markReloadGuard(): boolean {
  try {
    sessionStorage.setItem(SW_RELOAD_GUARD_KEY, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

export async function ensureServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  const url = swScriptUrl();
  try {
    return await navigator.serviceWorker.register(url, { updateViaCache: "none" });
  } catch {
    try {
      return await navigator.serviceWorker.register(url);
    } catch {
      return null;
    }
  }
}

function waitActivated(worker: ServiceWorker, timeoutMs: number): Promise<boolean> {
  if (worker.state === "activated") return Promise.resolve(true);
  if (worker.state === "redundant") return Promise.resolve(false);
  return new Promise((resolve) => {
    let timer = 0;
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      worker.removeEventListener("statechange", onChange);
      resolve(ok);
    };
    const onChange = () => {
      if (worker.state === "activated") finish(true);
      else if (worker.state === "redundant") finish(false);
    };
    timer = window.setTimeout(() => finish(worker.state === "activated"), timeoutMs);
    worker.addEventListener("statechange", onChange);
  });
}

async function applyWaitingWorker(reg: ServiceWorkerRegistration): Promise<void> {
  if (applying) return;
  applying = true;
  try {
    const waiting = reg.waiting;
    if (!waiting || userHasInteracted()) return;
    try {
      waiting.postMessage({ type: SW_SKIP_WAITING_TYPE });
    } catch {
      return;
    }
    const activated = await waitActivated(waiting, SW_ACTIVATE_TIMEOUT_MS);
    if (!activated || userHasInteracted()) return;
    if (document.visibilityState === "hidden") return;
    if (!markReloadGuard()) return;
    window.location.reload();
  } finally {
    applying = false;
  }
}

function considerUpdate(reg: ServiceWorkerRegistration): void {
  const decision = decideSwUpdate({
    surface: readSurface(),
    hasWaiting: Boolean(reg.waiting),
    pageAgeMs: Math.round(performance.now()),
    userInteracted: userHasInteracted(),
    reloadedRecently: wasSwReloadRecent(readReloadGuard(), Date.now(), SW_RELOAD_GUARD_MS),
    visible: document.visibilityState !== "hidden",
  });
  if (decision === "apply-on-launch") void applyWaitingWorker(reg);
}

function watchInstalled(reg: ServiceWorkerRegistration, worker: ServiceWorker | null): void {
  if (!worker) return;
  if (worker.state === "installed") {
    considerUpdate(reg);
    return;
  }
  worker.addEventListener("statechange", () => {
    if (worker.state === "installed") considerUpdate(reg);
  });
}

function checkForUpdate(reg: ServiceWorkerRegistration): void {
  const now = Date.now();
  if (now - lastUpdateCheck < SW_UPDATE_CHECK_GAP_MS) return;
  lastUpdateCheck = now;
  void reg.update().catch(() => {
    // Сеть или старый WebView — подписка на пуш от этого не зависит.
  });
}

/** Регистрация при открытии приложения. Повторный вызов ничего не делает. */
export function bootServiceWorker(): void {
  if (booted || typeof window === "undefined") return;
  armInteractionGuard();
  if (
    !shouldBootServiceWorker({
      production: process.env.NODE_ENV === "production",
      hasApi: "serviceWorker" in navigator,
      webdriver: navigator.webdriver === true,
    })
  ) {
    return;
  }
  booted = true;
  void (async () => {
    const reg = await ensureServiceWorkerRegistration();
    if (!reg) return;
    considerUpdate(reg);
    watchInstalled(reg, reg.installing);
    reg.addEventListener("updatefound", () => {
      watchInstalled(reg, reg.installing);
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible") return;
      // iOS иногда открывает ярлык скрытым. Пока человек не начал работу — можно включить ждущую версию.
      considerUpdate(reg);
      checkForUpdate(reg);
    });
    checkForUpdate(reg);
  })();
}
