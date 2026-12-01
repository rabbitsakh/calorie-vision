/** Шаг кнопок таймера отдыха. */
export const REST_NUDGE_SEC = 15;

/** Сдвигает конец отдыха. Отрицательный шаг не уводит таймер в прошлое. */
export function shiftRestEndsAt(endsAt: number | null, deltaSec: number, now: number): number {
  const base = endsAt != null && Number.isFinite(endsAt) && endsAt > now ? endsAt : now;
  const delta = Number.isFinite(deltaSec) ? deltaSec : 0;
  return Math.max(now, base + delta * 1000);
}
