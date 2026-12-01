import { dayVsCorridor } from "@/lib/stats-insights";

export type StatsPeriod = "week" | "month" | "quarter";

export function weightPeriodPhrase(period: StatsPeriod): string {
  if (period === "month") return "за месяц";
  if (period === "quarter") return "за 90 дней";
  return "за неделю";
}

export type WeightChangeBadge = {
  text: string;
  /** Снижение — акцент. Набор и ноль — нейтральная плашка, без красного. */
  tone: "loss" | "neutral";
};

/** Подпись изменения веса за выбранный период. Нет числа — нет плашки. */
export function weightChangeBadge(
  changeKg: number | null | undefined,
  period: StatsPeriod,
): WeightChangeBadge | null {
  if (changeKg == null || !Number.isFinite(changeKg)) return null;
  const phrase = weightPeriodPhrase(period);
  const rounded = Math.round(changeKg * 10) / 10;
  if (rounded === 0) return { text: `0 кг ${phrase}`, tone: "neutral" };
  const abs = formatKg(Math.abs(rounded));
  if (rounded < 0) return { text: `−${abs} кг ${phrase}`, tone: "loss" };
  return { text: `+${abs} кг ${phrase}`, tone: "neutral" };
}

function formatKg(value: number): string {
  const [whole, frac] = value.toFixed(1).split(".");
  if (frac === "0") return whole ?? "0";
  return `${whole},${frac}`;
}

/**
 * Сколько дней попало в коридор цели.
 * Классификация — dayVsCorridor из волны 5, вторая формула не заводится.
 * Нет цели — null, плитка не обещает «0 из N».
 */
export function countDaysInCalorieGoal(
  days: Array<{ calories: number }>,
  target: number | null | undefined,
): number | null {
  if (target == null || !(target > 0)) return null;
  return days.filter((day) => dayVsCorridor(day.calories, target) === "in").length;
}

/** Три подписи оси X: начало, середина, конец. Короче трёх точек — все, что есть. */
export function threeAxisLabelIndices(total: number): number[] {
  if (total <= 0) return [];
  if (total === 1) return [0];
  if (total === 2) return [0, 1];
  const mid = Math.round((total - 1) / 2);
  return [0, mid, total - 1];
}

export type CalorieBarFill = "gradient" | "today" | "today-over";

/** Сегодня — манго, сегодняшний перебор — цвет серии, остальные дни — градиент героя. */
export function calorieBarFill(input: {
  date: string;
  today: string;
  overTarget: boolean;
}): CalorieBarFill {
  if (input.date !== input.today) return "gradient";
  return input.overTarget ? "today-over" : "today";
}
