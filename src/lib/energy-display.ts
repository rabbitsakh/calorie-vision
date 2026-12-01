import { formatKcalCount } from "@/lib/day-card";

/**
 * Как показать энергию.
 * «Без цифр» заменяет крупные ккал словом. Точное число остаётся для тапа и aria.
 */

export const ENERGY_LOW_RATIO = 0.9;

export type EnergyWord = "мало" | "норма" | "много" | "записи есть" | "пока пусто";
export type EnergyTone = "low" | "ok" | "high" | "neutral";

export type EnergyBand = {
  word: EnergyWord;
  tone: EnergyTone;
};

/** Тонкая обёртка. Совпадает с formatKcalCount, пока числа на экране. */
export function formatEnergyKcal(value: number): string {
  return formatKcalCount(value);
}

/**
 * Словарь дня.
 * Без цели не пишем «норма».
 * «Мало» — меньше 90% цели или ниже уже посчитанного коридора.
 * «Много» — выше цели, а если коридор передан — выше его верхней границы.
 */
export function energyBand(input: {
  eaten: number;
  target: number | null | undefined;
  corridorRatio?: number | null;
}): EnergyBand {
  const eaten = Number.isFinite(input.eaten) ? Math.max(0, input.eaten) : 0;
  const target =
    input.target != null && Number.isFinite(input.target) && input.target > 0 ? input.target : null;
  if (target == null) {
    return eaten > 0
      ? { word: "записи есть", tone: "neutral" }
      : { word: "пока пусто", tone: "neutral" };
  }
  const corridor =
    input.corridorRatio != null && Number.isFinite(input.corridorRatio) && input.corridorRatio >= 0
      ? input.corridorRatio
      : null;
  const lowLine =
    corridor != null ? Math.max(target * ENERGY_LOW_RATIO, target * (1 - corridor)) : target * ENERGY_LOW_RATIO;
  const highLine = corridor != null ? target * (1 + corridor) : target;
  if (eaten < lowLine) return { word: "мало", tone: "low" };
  if (eaten > highLine) return { word: "много", tone: "high" };
  return { word: "норма", tone: "ok" };
}

/** Скринридер всегда слышит и слово, и точные ккал. */
export function energyAria(eaten: number, word: string): string {
  return `${word}, ${formatEnergyKcal(eaten)} ккал`;
}
