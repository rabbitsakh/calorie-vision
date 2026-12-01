/**
 * Показ главного экрана: приветствие, кольцо калорий, уровень воды.
 * Только числа и подписи. Сеть и обработчики остаются в компонентах.
 */

import { formatKcalCount } from "@/lib/day-card";
import { hourInTimezone } from "@/lib/meal-type";

/** 05–11 утро, 12–16 день, 17–22 вечер, иначе ночь. Час — в поясе tz. */
export function greetingFor(date: Date, timeZone?: string | null): string {
  const hour = hourInTimezone(date, timeZone);
  if (hour >= 5 && hour < 12) return "Доброе утро";
  if (hour >= 12 && hour < 17) return "Добрый день";
  if (hour >= 17 && hour < 23) return "Добрый вечер";
  return "Доброй ночи";
}

export type CalorieRing = {
  /** Доля дуги 0…1. При переборе кольцо замкнуто. */
  ratio: number;
  over: boolean;
  /** Подпись в центре кольца. */
  caption: string;
  /** Число в центре. */
  value: string;
  ariaLabel: string;
};

/** Кольцо калорий. Без цели дуга пустая, в центре съеденное. Перебор замыкает дугу. */
export function calorieRing(eaten: number, target: number | null | undefined): CalorieRing {
  const safeEaten = Number.isFinite(eaten) ? Math.max(0, eaten) : 0;
  const eatenText = formatKcalCount(safeEaten);
  const goal = target != null && Number.isFinite(target) && target > 0 ? target : null;
  if (goal == null) {
    return {
      ratio: 0,
      over: false,
      caption: "ккал",
      value: eatenText,
      ariaLabel: `Съедено ${eatenText} ккал`,
    };
  }
  const roundedGoal = Math.round(goal);
  const roundedEaten = Math.round(safeEaten);
  const left = roundedGoal - roundedEaten;
  const over = left < 0;
  const goalText = formatKcalCount(roundedGoal);
  if (over) {
    const extra = formatKcalCount(-left);
    return {
      ratio: 1,
      over: true,
      caption: "сверх",
      value: extra,
      ariaLabel: `Съедено ${eatenText} из ${goalText} ккал, сверх цели ${extra}`,
    };
  }
  const leftText = formatKcalCount(left);
  return {
    ratio: roundedGoal === 0 ? 0 : roundedEaten / roundedGoal,
    over: false,
    caption: "осталось",
    value: leftText,
    ariaLabel: `Съедено ${eatenText} из ${goalText} ккал, осталось ${leftText}`,
  };
}

export const CALORIE_RING_RADIUS = 54;
export const CALORIE_RING_STROKE = 14;

/** Длина окружности и stroke-dashoffset для доли 0…1. */
export function calorieRingDash(ratio: number, radius = CALORIE_RING_RADIUS): {
  circumference: number;
  offset: number;
} {
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(1, Math.max(0, Number.isFinite(ratio) ? ratio : 0));
  return { circumference, offset: circumference * (1 - clamped) };
}

/** Доля полоски нутриента. Выше цели полоска полная, без цели — пустая. */
export function nutrientFillRatio(value: number, target: number | null | undefined): number {
  if (target == null || !Number.isFinite(target) || target <= 0) return 0;
  const current = Number.isFinite(value) ? Math.max(0, value) : 0;
  return Math.min(1, current / target);
}

/** Высота уровня воды: 0…1, выше цели остаётся полной. */
export function waterFillRatio(currentMl: number, targetMl: number): number {
  if (!Number.isFinite(targetMl) || targetMl <= 0) return 0;
  if (!Number.isFinite(currentMl) || currentMl <= 0) return 0;
  return Math.min(1, currentMl / targetMl);
}

/** «3 приёма» для шапки ленты дня. */
export function intakeCountLabel(count: number): string {
  const n = Math.max(0, Math.round(Number.isFinite(count) ? count : 0));
  const n10 = n % 10;
  const n100 = n % 100;
  const word =
    n10 === 1 && n100 !== 11 ? "приём" : n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14) ? "приёма" : "приёмов";
  return `${n} ${word}`;
}
