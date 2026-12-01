/**
 * Одна шкала воды: отметка «день засчитан» и цель от веса отдельно.
 */

import { WATER_HABIT_DAY_ML } from "@/lib/water-target";
import { formatWaterLiters } from "@/lib/water-display";

export function waterScaleMax(totalMl: number, targetMl: number, habitMl = WATER_HABIT_DAY_ML): number {
  return Math.max(totalMl, targetMl, habitMl, 1);
}

export function waterScaleMarks(
  totalMl: number,
  targetMl: number,
  habitMl = WATER_HABIT_DAY_ML,
): { fillPct: number; habitPct: number; goalPct: number } {
  const max = waterScaleMax(totalMl, targetMl, habitMl);
  return {
    fillPct: Math.min(100, Math.round((Math.max(0, totalMl) / max) * 100)),
    habitPct: Math.min(100, Math.round((habitMl / max) * 100)),
    goalPct: Math.min(100, Math.round((Math.max(0, targetMl) / max) * 100)),
  };
}

/** Подпись, когда привычка закрыта, а цель ещё впереди. */
export function waterHabitCaption(
  totalMl: number,
  targetMl: number,
  habitMl = WATER_HABIT_DAY_ML,
): string | null {
  if (!(totalMl >= habitMl) || !(targetMl > totalMl)) return null;
  const left = targetMl - totalMl;
  return `День по воде засчитан, до цели ещё ${formatWaterLiters(left)} л`;
}
