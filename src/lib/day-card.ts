import { applyHolidayBuffer } from "@/lib/holiday-buffer";

export type DayCardVariant = "today" | "past" | "ahead";

export type DayCardTraining = {
  trainingDay?: boolean;
  baseCalories?: number;
  calorieBonusKcal?: number;
};

/** Цель калорий одна и та же при листании: база, праздничный запас и надбавка зала. */
export function resolveDayCalorieGoal(input: {
  targetCalories: number | null | undefined;
  training?: DayCardTraining | null;
  holiday: boolean;
}): number | null {
  const training = input.training?.trainingDay ? input.training : null;
  const base = training ? training.baseCalories : input.targetCalories;
  if (base == null || !Number.isFinite(base) || base <= 0) return null;
  const bonus = training ? Math.max(0, Math.round(training.calorieBonusKcal ?? 0)) : 0;
  return applyHolidayBuffer(base, input.holiday) + bonus;
}

export function dayCardVariant(selectedDate: string, today: string): DayCardVariant {
  if (selectedDate === today) return "today";
  if (selectedDate > today) return "ahead";
  return "past";
}

/** 1240 → "1 240" с неразрывным пробелом, чтобы число не прыгало. */
export function formatKcalCount(value: number): string {
  const rounded = Math.max(0, Math.round(value));
  return rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
}

export type DayCardCopy = {
  variant: DayCardVariant;
  eyebrow: string;
  eatenText: string;
  goalText: string;
  accent: string;
  showAction: boolean;
};

export function buildDayCardCopy(input: {
  selectedDate: string;
  today: string;
  calories: number;
  calorieTarget: number | null;
  dateLabel: string;
}): DayCardCopy {
  const variant = dayCardVariant(input.selectedDate, input.today);
  const eaten = Math.max(0, Math.round(input.calories));
  const goal = input.calorieTarget != null && input.calorieTarget > 0 ? Math.round(input.calorieTarget) : null;
  let accent = "Итог";
  if (variant === "today") {
    if (goal == null) accent = "Осталось — укажите вес";
    else if (eaten <= goal) accent = `Осталось ${formatKcalCount(goal - eaten)} ккал`;
    else accent = `Сверх цели на ${formatKcalCount(eaten - goal)} ккал`;
  } else if (variant === "ahead") {
    accent = "Впереди";
  }
  return {
    variant,
    eyebrow: variant === "today" ? "Сегодня" : input.dateLabel,
    eatenText: formatKcalCount(eaten),
    goalText: goal == null ? "—" : formatKcalCount(goal),
    accent,
    showAction: variant === "today",
  };
}
