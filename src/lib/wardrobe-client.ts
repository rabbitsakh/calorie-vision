/**
 * Кэш надетого наряда. Сервер побеждает, когда ответ дошёл.
 * Офлайн-PUT не кладём в общую outbox: её переделывает другая волна.
 */

import type { GrowthStage } from "@/lib/mascot-growth";
import { GROWTH_STAGE_START, parseGrowthStage } from "@/lib/mascot-growth";
import type { WardrobeEquipped } from "@/lib/mascot-outfits";
import { isSceneId, parseSceneChoice, type SceneChoice, type SceneId } from "@/lib/mascot-scenes";
import { isMascotOutfitId } from "@/lib/mascot-skin";
import { withBasePath } from "@/lib/paths";
import { friendlyError, OFFLINE_SHOW_LATER } from "@/lib/read-api-json";
import type { WardrobeView } from "@/lib/wardrobe-eligibility";
import { parseEquipped } from "@/lib/wardrobe-store";

export const WARDROBE_EQUIPPED_KEY = "cv.wardrobe.equipped";
/** Только показ: какие наряды уже получены. На сервер не пишется. */
export const WARDROBE_OWNED_KEY = "cv.wardrobe.owned";
export const WARDROBE_PENDING_KEY = "cv.wardrobe.pending";
export const WARDROBE_CHECKED_KEY = "cv.wardrobe.checkedAt";
export const WARDROBE_TOAST_DAY_KEY = "cv.wardrobe.toastDay";
export const WARDROBE_GROWTH_KEY = "cv.wardrobe.growth";
export const WARDROBE_DAYS_KEY = "cv.wardrobe.totalDays";
export const WARDROBE_POINTS_KEY = "cv.wardrobe.growthPoints";
export const WARDROBE_SCENE_KEY = "cv.wardrobe.scene";
export const WARDROBE_SCENES_KEY = "cv.wardrobe.scenes";
export const WARDROBE_SYNC_EVENT = "cv-wardrobe-equipped";

const CHECK_GAP_MS = 10 * 60 * 1000;

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function readCachedEquipped(): WardrobeEquipped {
  const raw = storage()?.getItem(WARDROBE_EQUIPPED_KEY);
  return parseEquipped(raw);
}

export function parseOwnedIds(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const ids: string[] = [];
    for (const item of parsed) {
      if (typeof item === "string" && isMascotOutfitId(item) && !ids.includes(item)) ids.push(item);
    }
    return ids;
  } catch {
    return [];
  }
}

export function readCachedOwned(): string[] {
  return parseOwnedIds(storage()?.getItem(WARDROBE_OWNED_KEY));
}

function notifyWardrobe(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(WARDROBE_SYNC_EVENT));
  }
}

export function publishEquipped(value: WardrobeEquipped): void {
  storage()?.setItem(WARDROBE_EQUIPPED_KEY, value);
  notifyWardrobe();
}

/** Кэш показа. equipped не меняет и PUT не вызывает. */
export function publishOwned(ids: readonly string[]): void {
  storage()?.setItem(WARDROBE_OWNED_KEY, JSON.stringify(parseOwnedIds(JSON.stringify(ids))));
  notifyWardrobe();
}

export function readCachedGrowth(): GrowthStage {
  return parseGrowthStage(storage()?.getItem(WARDROBE_GROWTH_KEY)) ?? GROWTH_STAGE_START;
}

/** Очки роста. Пока сервер не ответил, берём кэш дней: тренировки догонят при синхронизации. */
export function readCachedGrowthPoints(): number {
  const raw = storage()?.getItem(WARDROBE_POINTS_KEY);
  if (raw == null || raw === "") return readCachedTotalDays();
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.floor(value);
}

export function readCachedTotalDays(): number {
  const value = Number(storage()?.getItem(WARDROBE_DAYS_KEY) ?? "0");
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.floor(value);
}

export function readCachedScene(): SceneChoice {
  return parseSceneChoice(storage()?.getItem(WARDROBE_SCENE_KEY)) ?? "auto";
}

export function readCachedUnlockedScenes(): SceneId[] {
  const raw = storage()?.getItem(WARDROBE_SCENES_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is SceneId => typeof id === "string" && isSceneId(id));
  } catch {
    return [];
  }
}

function rememberWorld(view: WardrobeView): void {
  const box = storage();
  if (!box || !view.growth || !view.scene) return;
  const points = Number.isFinite(view.growth.points)
    ? Math.max(0, Math.floor(view.growth.points))
    : view.growth.totalDays;
  box.setItem(WARDROBE_GROWTH_KEY, view.growth.stage);
  box.setItem(WARDROBE_DAYS_KEY, String(view.growth.totalDays));
  box.setItem(WARDROBE_POINTS_KEY, String(points));
  box.setItem(WARDROBE_SCENE_KEY, view.scene.choice);
  box.setItem(WARDROBE_SCENES_KEY, JSON.stringify(view.scene.unlocked));
}

function rememberView(view: WardrobeView): void {
  const box = storage();
  box?.setItem(WARDROBE_EQUIPPED_KEY, parseEquipped(view.equipped));
  const owned = view.items.filter((item) => item.owned).map((item) => item.id);
  box?.setItem(WARDROBE_OWNED_KEY, JSON.stringify(parseOwnedIds(JSON.stringify(owned))));
  rememberWorld(view);
  markWardrobeChecked();
  notifyWardrobe();
}

export function hasPendingWardrobeEquip(): boolean {
  return readPending() != null;
}

function readPending(): WardrobeEquipped | null {
  const raw = storage()?.getItem(WARDROBE_PENDING_KEY);
  if (!raw) return null;
  const parsed = parseEquipped(raw);
  if (parsed === "auto" && raw !== "auto") return null;
  return parsed;
}

function writePending(value: WardrobeEquipped | null): void {
  const box = storage();
  if (!box) return;
  if (!value) box.removeItem(WARDROBE_PENDING_KEY);
  else box.setItem(WARDROBE_PENDING_KEY, value);
}

export function markWardrobeChecked(now = Date.now()): void {
  storage()?.setItem(WARDROBE_CHECKED_KEY, String(now));
}

export function wardrobeCheckDue(now = Date.now()): boolean {
  const raw = Number(storage()?.getItem(WARDROBE_CHECKED_KEY) ?? "0");
  if (!Number.isFinite(raw) || raw <= 0) return true;
  return now - raw >= CHECK_GAP_MS;
}

export function readWardrobeToastDay(): string | null {
  return storage()?.getItem(WARDROBE_TOAST_DAY_KEY) ?? null;
}

export function writeWardrobeToastDay(day: string): void {
  storage()?.setItem(WARDROBE_TOAST_DAY_KEY, day);
}

async function readError(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string };
    return body.error || fallback;
  } catch {
    return fallback;
  }
}

export async function fetchWardrobe(): Promise<
  { ok: true; view: WardrobeView } | { ok: false; status: number; error: string }
> {
  try {
    const response = await fetch(withBasePath("/api/wardrobe"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ claim: true }),
    });
    if (!response.ok) {
      return { ok: false, status: response.status, error: await readError(response, "Не удалось открыть гардероб") };
    }
    const view = (await response.json()) as WardrobeView;
    rememberView(view);
    return { ok: true, view };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      error: friendlyError(error, "Не удалось открыть гардероб", OFFLINE_SHOW_LATER),
    };
  }
}

export async function saveEquipped(
  equipped: WardrobeEquipped,
): Promise<{ ok: true; view: WardrobeView | null; offline?: boolean } | { ok: false; error: string }> {
  const previous = readCachedEquipped();
  publishEquipped(equipped);
  writePending(equipped);
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { ok: true, view: null, offline: true };
  }
  try {
    const response = await fetch(withBasePath("/api/wardrobe"), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ equipped }),
    });
    if (!response.ok) {
      writePending(null);
      publishEquipped(previous);
      const fallback = response.status === 403 ? "Этот наряд ещё не получен" : "Не удалось сохранить наряд";
      return { ok: false, error: await readError(response, fallback) };
    }
    const view = (await response.json()) as WardrobeView;
    writePending(null);
    rememberView(view);
    return { ok: true, view };
  } catch {
    return { ok: true, view: null, offline: true };
  }
}

/** Повторить отложенное надевание, затем забрать сервер. Сервер побеждает. */
export async function syncWardrobe(): Promise<{ view: WardrobeView | null; unauthorized: boolean }> {
  const pending = readPending();
  if (pending) {
    const saved = await saveEquipped(pending);
    if (saved.ok && saved.view) return { view: saved.view, unauthorized: false };
    if (saved.ok && saved.offline) return { view: null, unauthorized: false };
  }
  try {
    const loaded = await fetchWardrobe();
    if (loaded.ok) return { view: loaded.view, unauthorized: false };
    if (loaded.status === 401) {
      writePending(null);
      publishEquipped("auto");
      publishOwned([]);
      return { view: null, unauthorized: true };
    }
    return { view: null, unauthorized: false };
  } catch {
    return { view: null, unauthorized: false };
  }
}

export async function saveScene(
  scene: SceneChoice,
): Promise<{ ok: true; view: WardrobeView | null } | { ok: false; error: string }> {
  const previous = readCachedScene();
  storage()?.setItem(WARDROBE_SCENE_KEY, scene);
  notifyWardrobe();
  try {
    const response = await fetch(withBasePath("/api/wardrobe"), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scene }),
    });
    if (!response.ok) {
      storage()?.setItem(WARDROBE_SCENE_KEY, previous);
      notifyWardrobe();
      const fallback = response.status === 403 ? "Эта сцена ещё закрыта" : "Не удалось сохранить сцену";
      return { ok: false, error: await readError(response, fallback) };
    }
    const view = (await response.json()) as WardrobeView;
    rememberView(view);
    return { ok: true, view };
  } catch {
    return { ok: true, view: null };
  }
}

export async function claimBelovedSecret(): Promise<boolean> {
  try {
    const response = await fetch(withBasePath("/api/wardrobe"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret: "beloved" }),
    });
    if (!response.ok) return false;
    const view = (await response.json()) as WardrobeView;
    if (view?.items && view.growth) rememberView(view);
    return true;
  } catch {
    return false;
  }
}

export async function markOutfitsSeen(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await fetch(withBasePath("/api/wardrobe"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ seen: ids }),
  });
}
