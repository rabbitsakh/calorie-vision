/**
 * Напоминание воды только при отставании от равномерного графика.
 * Ожидание растёт линейно с 8:00 до 21:00. Порог — доля цели, не «стакан».
 */

import { hourInTimezone } from "@/lib/meal-type";

export const WATER_PACE_START_HOUR = 8;
export const WATER_PACE_END_HOUR = 21;
export const WATER_PACE_LAG = 0.2;

export function expectedWaterMl(
  localHour: number,
  targetMl: number,
  startHour = WATER_PACE_START_HOUR,
  endHour = WATER_PACE_END_HOUR,
): number {
  if (!Number.isFinite(targetMl) || targetMl <= 0) return 0;
  const span = endHour - startHour;
  if (span <= 0) return targetMl;
  const fraction = Math.min(1, Math.max(0, (localHour - startHour) / span));
  return targetMl * fraction;
}

/** true, если выпито отстаёт от графика больше чем на 20% цели. */
export function shouldSendWaterReminder(input: {
  localHour: number;
  waterMl: number;
  targetMl: number;
  startHour?: number;
  endHour?: number;
  lagFraction?: number;
}): boolean {
  const target = input.targetMl;
  if (!Number.isFinite(target) || target <= 0) return false;
  const drunk = Math.max(0, input.waterMl);
  if (drunk >= target) return false;
  const expected = expectedWaterMl(
    input.localHour,
    target,
    input.startHour ?? WATER_PACE_START_HOUR,
    input.endHour ?? WATER_PACE_END_HOUR,
  );
  const lag = (expected - drunk) / target;
  return lag > (input.lagFraction ?? WATER_PACE_LAG);
}

export function shouldSendWaterReminderAt(
  now: Date,
  timeZone: string,
  waterMl: number,
  targetMl: number,
): boolean {
  return shouldSendWaterReminder({
    localHour: hourInTimezone(now, timeZone),
    waterMl,
    targetMl,
  });
}
