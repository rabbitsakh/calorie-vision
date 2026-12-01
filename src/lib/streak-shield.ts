/** Подпись щита заморозки. Правило серии не меняется — только текст. */

import { shiftDateKeyUtc } from "@/lib/streak-utils";

export const STREAK_SHIELD_READY = "Запас на неделю: 1";
export const STREAK_SHIELD_USED = "Запас использован";
export const STREAK_SAVED_COPY = "Серия сохранена — вчера сработал запас";

export function streakShieldCopy(freezeAvailable: boolean | null | undefined): string {
  return freezeAvailable ? STREAK_SHIELD_READY : STREAK_SHIELD_USED;
}

/** Один раз, если вчерашний день заморожен и серия из-за этого жива. */
export function streakSavedEvent(input: {
  today: string;
  frozenDates: readonly string[];
  streak: number;
}): { date: string; text: string } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.today)) return null;
  if (input.streak < 1) return null;
  const yesterday = shiftDateKeyUtc(input.today, -1);
  if (!input.frozenDates.includes(yesterday)) return null;
  return { date: yesterday, text: STREAK_SAVED_COPY };
}

export function shouldShowStreakSaved(seenDate: string | null | undefined, eventDate: string): boolean {
  return seenDate !== eventDate;
}
