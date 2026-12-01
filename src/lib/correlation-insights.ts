/**
 * Три связки для «Прогресса». Каждая молчит, пока мало данных:
 * меньше 14 дней или меньше 4 дней в группе. Показывается одна.
 */

import { shiftDateKey } from "@/lib/dates";

export const CORRELATION_MIN_DAYS = 14;
export const CORRELATION_MIN_GROUP = 4;

export type CorrelationDay = {
  date: string;
  protein: number;
  gym: boolean;
  waterMl: number;
  waterGoalMl: number;
  weightKg: number | null;
  lateDinner: boolean;
  calories: number;
};

export type CorrelationInsight = {
  id: "protein-gym" | "water-weight" | "late-dinner";
  title: string;
  body: string;
};

function average(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function hasSpan(days: readonly CorrelationDay[], span?: number): boolean {
  return (span ?? days.length) >= CORRELATION_MIN_DAYS;
}

export function proteinGymInsight(days: readonly CorrelationDay[], span?: number): CorrelationInsight | null {
  if (!hasSpan(days, span)) return null;
  const gym = days.filter((day) => day.gym && day.protein > 0);
  const rest = days.filter((day) => !day.gym && day.protein > 0);
  if (gym.length < CORRELATION_MIN_GROUP || rest.length < CORRELATION_MIN_GROUP) return null;
  const gymAvg = Math.round(average(gym.map((day) => day.protein)));
  const restAvg = Math.round(average(rest.map((day) => day.protein)));
  const relation =
    gymAvg === restAvg
      ? "столько же, сколько в дни без зала"
      : gymAvg > restAvg
        ? `выше, чем без зала (${restAvg} г)`
        : `ниже, чем без зала (${restAvg} г)`;
  return {
    id: "protein-gym",
    title: "Белок и зал",
    body: `В дни зала белка в среднем ${gymAvg} г — ${relation}. Считались дни с записью белка: ${gym.length} с тренировкой и ${rest.length} без.`,
  };
}

export function waterWeightInsight(days: readonly CorrelationDay[], span?: number): CorrelationInsight | null {
  if (!hasSpan(days, span)) return null;
  const byDate = new Map(days.map((day) => [day.date, day]));
  const above: number[] = [];
  const below: number[] = [];
  for (const day of days) {
    if (!(day.waterMl > 0) || !(day.waterGoalMl > 0)) continue;
    const later = byDate.get(shiftDateKey(day.date, 7));
    if (!later || later.weightKg == null || !(later.weightKg > 0)) continue;
    if (day.weightKg == null || !(day.weightKg > 0)) continue;
    const delta = Math.round((later.weightKg - day.weightKg) * 10) / 10;
    if (day.waterMl >= day.waterGoalMl) above.push(delta);
    else below.push(delta);
  }
  if (above.length < CORRELATION_MIN_GROUP || below.length < CORRELATION_MIN_GROUP) return null;
  const aboveAvg = Math.round(average(above) * 10) / 10;
  const belowAvg = Math.round(average(below) * 10) / 10;
  const format = (value: number) => `${value > 0 ? "+" : ""}${value.toFixed(1)} кг`;
  return {
    id: "water-weight",
    title: "Вода и вес",
    body: `Через неделю после дней выше цели по воде вес в среднем ${format(aboveAvg)}, после дней ниже цели — ${format(belowAvg)}. Это наблюдение по вашим записям.`,
  };
}

export function lateDinnerInsight(days: readonly CorrelationDay[], span?: number): CorrelationInsight | null {
  if (!hasSpan(days, span)) return null;
  const byDate = new Map(days.map((day) => [day.date, day]));
  const late: number[] = [];
  const early: number[] = [];
  for (const day of days) {
    if (!(day.calories > 0)) continue;
    const next = byDate.get(shiftDateKey(day.date, 1));
    if (!next || !(next.calories > 0)) continue;
    if (day.lateDinner) late.push(next.calories);
    else early.push(next.calories);
  }
  if (late.length < CORRELATION_MIN_GROUP || early.length < CORRELATION_MIN_GROUP) return null;
  const lateAvg = Math.round(average(late));
  const earlyAvg = Math.round(average(early));
  const delta = lateAvg - earlyAvg;
  const compare =
    Math.abs(delta) < 30
      ? "почти как после более раннего ужина"
      : delta > 0
        ? `примерно на ${delta} ккал больше, чем после дня без позднего ужина`
        : `примерно на ${Math.abs(delta)} ккал меньше, чем после дня без позднего ужина`;
  return {
    id: "late-dinner",
    title: "Поздний ужин",
    body: `После ужина позже 21:00 следующий день в среднем ${lateAvg} ккал — ${compare}.`,
  };
}

/** Не больше одной связки. Сначала белок и зал, затем вода и вес, затем поздний ужин. */
export function pickCorrelationInsight(
  days: readonly CorrelationDay[],
  span?: number,
): CorrelationInsight | null {
  return proteinGymInsight(days, span) ?? waterWeightInsight(days, span) ?? lateDinnerInsight(days, span);
}
