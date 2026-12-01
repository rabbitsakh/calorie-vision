/**
 * Наряд по ситуации в режиме «Авто».
 * Это только показ: equipped остаётся "auto", в uiPrefsJson ничего не пишем.
 * Первое совпавшее правило побеждает. Нет подходящего полученного наряда — null,
 * и экран оставляет сезон или праздник, как resolveMascotSkin.
 */

import type { WardrobeEquipped } from "@/lib/mascot-outfits";
import { isMascotOutfitId, type MascotLookId, type MascotOutfitId } from "@/lib/mascot-skin";

export const SITUATION_NIGHT_OUTFIT = "pajama" as const;
export const SITUATION_WORKOUT_OUTFIT = "sport" as const;
export const SITUATION_CHEF_OUTFIT = "chef" as const;

export type SituationOutfitInput = {
  /** Локальный час 0–23. Вне диапазона ночь и «Повар» не срабатывают. */
  hour: number;
  pathname: string;
  /**
   * true только если кэш сегодняшнего дня уже есть и в нём нет ни одной записи еды.
   * Кэша нет — false: «Повара» не показываем вслепую.
   */
  diaryEmpty: boolean;
  /** Незавершённая тренировка уже видна на клиенте, без нового запроса. */
  workoutActive: boolean;
  owned: readonly string[];
};

export function isNightSituationHour(hour: number): boolean {
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return false;
  return hour >= 22 || hour <= 4;
}

export function isChefSituationHour(hour: number): boolean {
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return false;
  return hour >= 11 && hour <= 15;
}

/** /workouts и вложенные. /workouts-extra не считается. */
export function isWorkoutsPath(pathname: string): boolean {
  const bare = pathname.split("?")[0]?.split("#")[0] ?? "";
  const path = bare.length > 1 && bare.endsWith("/") ? bare.slice(0, -1) : bare;
  return path === "/workouts" || path.startsWith("/workouts/");
}

/** Идёт тренировка: часы бегут или на паузе, сессия не закрыта. */
export function isSituationWorkout(session: {
  clockStatus?: string | null;
  endedAt?: string | null;
}): boolean {
  if (session.endedAt) return false;
  return session.clockStatus === "running" || session.clockStatus === "paused";
}

export function resolveSituationOutfit(input: SituationOutfitInput): MascotOutfitId | null {
  const owned = new Set(input.owned.filter((id) => isMascotOutfitId(id)));
  if (isNightSituationHour(input.hour) && owned.has(SITUATION_NIGHT_OUTFIT)) {
    return SITUATION_NIGHT_OUTFIT;
  }
  const training = isWorkoutsPath(input.pathname) || input.workoutActive;
  if (training && owned.has(SITUATION_WORKOUT_OUTFIT)) {
    return SITUATION_WORKOUT_OUTFIT;
  }
  if (isChefSituationHour(input.hour) && input.diaryEmpty && owned.has(SITUATION_CHEF_OUTFIT)) {
    return SITUATION_CHEF_OUTFIT;
  }
  return null;
}

/**
 * Ручной наряд и «Обычный» перекрывают ситуацию.
 * auto без ситуации — null: дальше сезон или праздник.
 */
export function displayLookForEquipped(
  equipped: WardrobeEquipped,
  situation: MascotOutfitId | null,
): MascotLookId | null {
  if (equipped === "auto") return situation;
  return equipped;
}

export type SituationClock = {
  hour: number;
  diaryEmpty: boolean;
  workoutActive: boolean;
};

/** Тот же показ — тот же объект, чтобы не перерисовывать всё приложение. */
export function nextSituationClock(prev: SituationClock, next: SituationClock): SituationClock {
  if (
    prev.hour === next.hour &&
    prev.diaryEmpty === next.diaryEmpty &&
    prev.workoutActive === next.workoutActive
  ) {
    return prev;
  }
  return next;
}

export function isDiaryEmptySnapshot(snapshot: unknown): boolean {
  if (!snapshot || typeof snapshot !== "object") return false;
  const meals = (snapshot as { meals?: unknown }).meals;
  if (!meals || typeof meals !== "object") return false;
  const entries = (meals as { entries?: unknown }).entries;
  if (!Array.isArray(entries)) return false;
  return entries.length === 0;
}

/** Нет кэша, битый json или нет ключа сегодня — дневник считаем непустым. */
export function diaryEmptyFromCacheJson(raw: string | null | undefined, todayKey: string): boolean {
  if (!raw || !todayKey) return false;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return false;
    const record = parsed as Record<string, unknown>;
    if (Object.prototype.hasOwnProperty.call(record, todayKey)) {
      return isDiaryEmptySnapshot(record[todayKey]);
    }
    for (const value of Object.values(record)) {
      if (!value || typeof value !== "object") continue;
      const row = value as { date?: unknown; today?: unknown };
      if (row.date === todayKey && row.today === todayKey) return isDiaryEmptySnapshot(value);
    }
    return false;
  } catch {
    return false;
  }
}
