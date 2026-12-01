/**
 * Медиана локального часа приёма за 14 дней.
 * Час сам не меняется: настройки только предлагают кнопку.
 */

import { hourInTimezone } from "@/lib/meal-type";

export const HABIT_WINDOW_DAYS = 14;
export const HABIT_MIN_SAMPLES = 5;

export type HabitMealType = "BREAKFAST" | "LUNCH" | "DINNER";

export type HabitMealStamp = {
  mealType: string | null;
  eatenAt?: string | Date | null;
  createdAt: string | Date;
};

export function medianHour(hours: readonly number[]): number | null {
  const clean = hours.filter((hour) => Number.isFinite(hour) && hour >= 0 && hour <= 23);
  if (clean.length === 0) return null;
  const sorted = [...clean].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
  }
  return sorted[mid]!;
}

function stampMs(entry: HabitMealStamp): number {
  const raw = entry.eatenAt ?? entry.createdAt;
  const date = raw instanceof Date ? raw : new Date(raw);
  return date.getTime();
}

export function habitMealHours(input: {
  entries: readonly HabitMealStamp[];
  mealType: HabitMealType;
  timeZone: string;
  now?: Date;
  windowDays?: number;
  minSamples?: number;
}): number | null {
  const now = input.now ?? new Date();
  const windowDays = input.windowDays ?? HABIT_WINDOW_DAYS;
  const minSamples = input.minSamples ?? HABIT_MIN_SAMPLES;
  const from = now.getTime() - windowDays * 86_400_000;
  const hours: number[] = [];
  for (const entry of input.entries) {
    if (entry.mealType !== input.mealType) continue;
    const ms = stampMs(entry);
    if (!Number.isFinite(ms) || ms < from || ms > now.getTime() + 60_000) continue;
    const when = new Date(ms);
    hours.push(hourInTimezone(when, input.timeZone));
  }
  if (hours.length < minSamples) return null;
  return medianHour(hours);
}

const MEAL_VERB: Record<HabitMealType, string> = {
  BREAKFAST: "завтракаете",
  LUNCH: "обедаете",
  DINNER: "ужинаете",
};

export function habitHourPrompt(mealType: HabitMealType, hour: number): string {
  const hh = String(Math.min(23, Math.max(0, Math.trunc(hour)))).padStart(2, "0");
  return `Обычно вы ${MEAL_VERB[mealType]} в ${hh} — напоминать в ${hh}?`;
}
