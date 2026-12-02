/**
 * Ярлыки иконки и виджет: разбор query и запоминание действия до входа.
 * Сессию и токены сюда не кладём.
 */

import { parseMealQueryParam } from "@/lib/push-deeplink";
import type { MealType } from "@/types";

export const PENDING_DEEP_LINK_KEY = "cv-pending-deep-link-v1";
const PENDING_TTL_MS = 30 * 60 * 1000;

export type AppDeepLink =
  | { kind: "photo"; mealType?: MealType }
  | { kind: "water"; ml: number }
  | { kind: "workout-start" };

export type DeepLinkStep =
  | { type: "navigate"; href: string }
  | { type: "photo"; mealType?: MealType }
  | { type: "water"; ml: number };

type Store = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

type StoredLink = { link: AppDeepLink; at: number };

function browserStore(): Store | null {
  try {
    if (typeof sessionStorage === "undefined") return null;
    return sessionStorage;
  } catch {
    return null;
  }
}

function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0]?.trim() ?? "";
  return value?.trim() ?? "";
}

/** 250 по умолчанию. Мусор и выход за 1…5000 тоже становятся стаканом 250. */
export function parseShortcutWaterMl(raw: string | null | undefined): number {
  if (raw == null || raw.trim() === "") return 250;
  const ml = Math.round(Number(raw));
  if (!Number.isFinite(ml) || ml < 1 || ml > 5000) return 250;
  return ml;
}

function barePath(pathname: string): string {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === "/ration" || path.endsWith("/ration")) return "/ration";
  if (path === "/workouts" || path.endsWith("/workouts")) return "/workouts";
  if (path === "/") return "/";
  return path;
}

/** Ссылка ярлыка. Чужие query не считаем действием. */
export function parseAppDeepLink(href: string): AppDeepLink | null {
  let url: URL;
  try {
    url = new URL(href, "https://calorievision.ru");
  } catch {
    return null;
  }
  const path = barePath(url.pathname);
  const add = url.searchParams.get("add")?.trim() ?? "";
  const meal = parseMealQueryParam(url.searchParams.get("meal"));
  const start = url.searchParams.get("start") === "1";
  const onApp = path === "/" || path === "/ration" || path === "/workouts";
  if (!onApp) return null;
  if (start && add !== "photo" && add !== "water") return { kind: "workout-start" };
  if (path === "/workouts") return null;
  if (add === "water") return { kind: "water", ml: parseShortcutWaterMl(url.searchParams.get("ml")) };
  if (add === "photo" || meal) return { kind: "photo", ...(meal ? { mealType: meal } : {}) };
  return null;
}

/** Убрать обработанные параметры. date и ref остаются. */
export function hrefWithoutDeepLinkParams(href: string): string {
  const url = new URL(href, "https://calorievision.ru");
  url.searchParams.delete("add");
  url.searchParams.delete("ml");
  url.searchParams.delete("meal");
  url.searchParams.delete("start");
  const query = url.searchParams.toString();
  return `${url.pathname}${query ? `?${query}` : ""}${url.hash}`;
}

/**
 * Куда идти с главной, если человек уже вошёл.
 * Ярлык воды с «/» не теряет ml.
 */
export function homeRedirectForQuery(params: {
  [key: string]: string | string[] | undefined;
}): string {
  const start = first(params.start);
  const add = first(params.add);
  if (start === "1" && add !== "photo" && add !== "water") return "/workouts/?start=1";
  const search = new URLSearchParams();
  for (const key of ["add", "ml", "meal", "date", "ref"]) {
    const value = first(params[key]);
    if (value) search.set(key, value);
  }
  const query = search.toString();
  return query ? `/ration/?${query}` : "/ration/";
}

/**
 * На нужном экране действие выполняется сразу.
 * Иначе оставляем query, чтобы следующая страница его запомнила.
 */
export function deepLinkNavigation(link: AppDeepLink, pathname: string): DeepLinkStep {
  const path = barePath(pathname);
  if (link.kind === "workout-start") {
    if (path !== "/workouts") return { type: "navigate", href: "/workouts/?start=1" };
    return { type: "navigate", href: "/workouts/?new=1" };
  }
  if (path !== "/ration") {
    if (link.kind === "water") return { type: "navigate", href: `/ration/?add=water&ml=${link.ml}` };
    const meal = link.mealType ? `&meal=${link.mealType}` : "";
    return { type: "navigate", href: `/ration/?add=photo${meal}` };
  }
  if (link.kind === "water") return { type: "water", ml: link.ml };
  return { type: "photo", mealType: link.mealType };
}

function readStored(storage: Store, now: number): StoredLink | null {
  const raw = storage.getItem(PENDING_DEEP_LINK_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as StoredLink;
    if (!parsed || typeof parsed !== "object" || typeof parsed.at !== "number") return null;
    if (now - parsed.at > PENDING_TTL_MS) return null;
    if (!parsed.link || typeof parsed.link !== "object" || !("kind" in parsed.link)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function stashDeepLink(link: AppDeepLink, storage: Store | null = browserStore(), now = Date.now()): void {
  if (!storage) return;
  const row: StoredLink = { link, at: now };
  storage.setItem(PENDING_DEEP_LINK_KEY, JSON.stringify(row));
}

export function peekPendingDeepLink(storage: Store | null = browserStore(), now = Date.now()): AppDeepLink | null {
  if (!storage) return null;
  const row = readStored(storage, now);
  if (!row) {
    if (storage.getItem(PENDING_DEEP_LINK_KEY)) storage.removeItem(PENDING_DEEP_LINK_KEY);
    return null;
  }
  return row.link;
}

export function takePendingDeepLink(storage: Store | null = browserStore(), now = Date.now()): AppDeepLink | null {
  const link = peekPendingDeepLink(storage, now);
  storage?.removeItem(PENDING_DEEP_LINK_KEY);
  return link;
}

/** Запомнить действие и вернуть адрес без ярлыковых query. Нет действия — null. */
export function capturePageDeepLink(
  href: string,
  storage: Store | null = browserStore(),
  now = Date.now(),
): string | null {
  const link = parseAppDeepLink(href);
  if (!link) return null;
  stashDeepLink(link, storage, now);
  return hrefWithoutDeepLinkParams(href);
}
