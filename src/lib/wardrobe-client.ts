/**
 * Кэш надетого наряда. Сервер побеждает, когда ответ дошёл.
 * Офлайн-PUT не кладём в общую outbox: её переделывает другая волна.
 */

import type { WardrobeEquipped } from "@/lib/mascot-outfits";
import { withBasePath } from "@/lib/paths";
import type { WardrobeView } from "@/lib/wardrobe-eligibility";
import { parseEquipped } from "@/lib/wardrobe-store";

export const WARDROBE_EQUIPPED_KEY = "cv.wardrobe.equipped";
export const WARDROBE_PENDING_KEY = "cv.wardrobe.pending";
export const WARDROBE_CHECKED_KEY = "cv.wardrobe.checkedAt";
export const WARDROBE_TOAST_DAY_KEY = "cv.wardrobe.toastDay";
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

export function publishEquipped(value: WardrobeEquipped): void {
  storage()?.setItem(WARDROBE_EQUIPPED_KEY, value);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(WARDROBE_SYNC_EVENT));
  }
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
  const response = await fetch(withBasePath("/api/wardrobe"), { cache: "no-store" });
  if (!response.ok) {
    return { ok: false, status: response.status, error: await readError(response, "Не удалось открыть гардероб") };
  }
  const view = (await response.json()) as WardrobeView;
  publishEquipped(parseEquipped(view.equipped));
  markWardrobeChecked();
  return { ok: true, view };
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
    publishEquipped(parseEquipped(view.equipped));
    markWardrobeChecked();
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
      return { view: null, unauthorized: true };
    }
    return { view: null, unauthorized: false };
  } catch {
    return { view: null, unauthorized: false };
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
