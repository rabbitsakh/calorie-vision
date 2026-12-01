/**
 * «Как обычно в это время»: блюдо, которое чаще всего едят в этот час
 * и в этот день недели за последние 28 суток. Меньше трёх попаданий — подсказки нет.
 */

import { localHour, localWeekday } from "@/lib/push-reminders";
import type { SaveMealInput } from "@/lib/save-meal";

/** Верх границы «14–28 дней»: смотрим четыре недели, не дальше. */
export const USUAL_MEAL_WINDOW_DAYS = 28;
export const USUAL_MEAL_MIN_HITS = 3;

export type UsualMealRecord = {
  name: string;
  eatenAt: string | Date;
  calories: number;
  protein?: number | null;
  fat?: number | null;
  carbs?: number | null;
  fiber?: number | null;
  sugar?: number | null;
  portionGrams?: number | null;
};

export type UsualMealSuggestion = {
  name: string;
  count: number;
  hour: number;
  calories: number;
  protein: number | null;
  fat: number | null;
  carbs: number | null;
  fiber: number | null;
  sugar: number | null;
  portionGrams: number | null;
};

function normalizeName(value: string): string {
  return value.trim().toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ");
}

function hourNear(left: number, right: number): boolean {
  const delta = Math.abs(left - right);
  return delta <= 1 || delta >= 23;
}

function eatenAtMs(value: string | Date): number {
  const date = value instanceof Date ? value : new Date(value);
  const ms = date.getTime();
  return Number.isFinite(ms) ? ms : Number.NaN;
}

export function usualMealAt(
  meals: readonly UsualMealRecord[],
  now: Date,
  timeZone?: string | null,
): UsualMealSuggestion | null {
  const zone = timeZone?.trim() || "UTC";
  const hour = localHour(zone, now);
  const weekday = localWeekday(zone, now);
  const newest = now.getTime();
  const oldest = newest - USUAL_MEAL_WINDOW_DAYS * 24 * 60 * 60 * 1000;

  type Bucket = {
    count: number;
    latestAt: number;
    latest: UsualMealRecord;
    display: string;
  };
  const buckets = new Map<string, Bucket>();

  for (const meal of meals) {
    const at = eatenAtMs(meal.eatenAt);
    if (!Number.isFinite(at) || at > newest || at < oldest) continue;
    const when = new Date(at);
    if (localWeekday(zone, when) !== weekday) continue;
    if (!hourNear(localHour(zone, when), hour)) continue;
    const display = meal.name.trim();
    const key = normalizeName(display);
    if (!key) continue;
    const current = buckets.get(key);
    if (!current) {
      buckets.set(key, { count: 1, latestAt: at, latest: meal, display });
      continue;
    }
    current.count += 1;
    if (at >= current.latestAt) {
      current.latestAt = at;
      current.latest = meal;
      current.display = display;
    }
  }

  let best: Bucket | null = null;
  for (const bucket of buckets.values()) {
    if (bucket.count < USUAL_MEAL_MIN_HITS) continue;
    if (
      !best ||
      bucket.count > best.count ||
      (bucket.count === best.count && bucket.latestAt > best.latestAt)
    ) {
      best = bucket;
    }
  }
  if (!best) return null;
  return {
    name: best.display,
    count: best.count,
    hour,
    calories: Math.round(best.latest.calories),
    protein: best.latest.protein ?? null,
    fat: best.latest.fat ?? null,
    carbs: best.latest.carbs ?? null,
    fiber: best.latest.fiber ?? null,
    sugar: best.latest.sugar ?? null,
    portionGrams: best.latest.portionGrams ?? null,
  };
}

export function usualMealChipText(suggestion: UsualMealSuggestion): string {
  const hh = String(suggestion.hour).padStart(2, "0");
  return `Обычно в ${hh}:00: ${suggestion.name}. Повторить`;
}

/** Те же граммы и КБЖУ последнего такого сохранения — одним сохранением, без второго подтверждения. */
export function usualMealRepeatInput(
  suggestion: UsualMealSuggestion,
  extras: { date: string; eatenAt?: string; mealType?: string; clientRequestId?: string },
): SaveMealInput {
  return {
    date: extras.date,
    dishName: suggestion.name,
    calories: suggestion.calories,
    ...(suggestion.protein != null ? { protein: suggestion.protein } : {}),
    ...(suggestion.fat != null ? { fat: suggestion.fat } : {}),
    ...(suggestion.carbs != null ? { carbs: suggestion.carbs } : {}),
    ...(suggestion.fiber != null ? { fiber: suggestion.fiber } : {}),
    ...(suggestion.sugar != null ? { sugar: suggestion.sugar } : {}),
    ...(suggestion.portionGrams != null ? { portionGrams: suggestion.portionGrams } : {}),
    ...(extras.mealType ? { mealType: extras.mealType } : {}),
    ...(extras.eatenAt ? { eatenAt: extras.eatenAt } : {}),
    ...(extras.clientRequestId ? { clientRequestId: extras.clientRequestId } : {}),
  };
}
