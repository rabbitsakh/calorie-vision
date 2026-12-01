"use client";

import type { ReactNode } from "react";
import { useOptionalRationDay } from "@/components/RationDayProvider";
import { buildDayCardCopy, resolveDayCalorieGoal, formatKcalCount } from "@/lib/day-card";
import { formatDateWords } from "@/lib/dates";
import { isHolidayBufferOn } from "@/lib/holiday-buffer";
import { formatWaterOf } from "@/lib/water-display";
import "@/styles/day-card.css";

export type DayCardFacts = {
  calories: number;
  calorieTarget: number | null;
  protein: number;
  proteinTarget: number | null;
  fat: number;
  fatTarget: number | null;
  carbs: number;
  carbsTarget: number | null;
  waterMl: number;
  waterTarget: number;
};

type Props = {
  selectedDate: string;
  today: string;
  /** Подмена данных для превью. Иначе числа берутся из RationDayProvider. */
  facts?: DayCardFacts;
  action?: ReactNode;
};

function macroText(value: number, target: number | null): string {
  const shown = formatKcalCount(value);
  if (target == null || target <= 0) return `${shown} г`;
  return `${shown}/${formatKcalCount(target)} г`;
}

export function DayCard({ selectedDate, today, facts, action }: Props) {
  const day = useOptionalRationDay();
  const meals = day?.data?.date === selectedDate ? day.data.meals : null;
  const water = day?.data?.date === selectedDate ? day.data.water : null;
  const resolved: DayCardFacts = facts ?? {
    calories: meals?.totalCalories ?? 0,
    calorieTarget: resolveDayCalorieGoal({
      targetCalories: meals?.target?.calories ?? null,
      training: meals?.trainingDay ?? null,
      holiday: isHolidayBufferOn(selectedDate),
    }),
    protein: meals?.totalProtein ?? 0,
    proteinTarget: meals?.target?.protein ?? null,
    fat: meals?.totalFat ?? 0,
    fatTarget: meals?.target?.fat ?? null,
    carbs: meals?.totalCarbs ?? 0,
    carbsTarget: meals?.target?.carbs ?? null,
    waterMl: water?.totalMl ?? 0,
    waterTarget: water?.target ?? 0,
  };
  const copy = buildDayCardCopy({
    selectedDate,
    today,
    calories: resolved.calories,
    calorieTarget: resolved.calorieTarget,
    dateLabel: formatDateWords(selectedDate),
  });
  const waiting = !facts && !meals && Boolean(day?.loading);

  return (
    <section className="day-card" data-testid="day-card" aria-label={copy.eyebrow} aria-busy={waiting}>
      <p className="day-card__eyebrow">{copy.eyebrow}</p>
      <p className="day-card__kcal">
        <span className="day-card__eaten" data-testid="day-card-eaten">
          {waiting ? "—" : copy.eatenText}
        </span>
        <span className="day-card__slash">/</span>
        <span className="day-card__goal" data-testid="day-card-goal">
          {waiting ? "—" : copy.goalText}
        </span>
        <span className="day-card__unit">ккал</span>
      </p>
      <p className="day-card__accent" data-variant={copy.variant}>
        {waiting ? "Считаем день" : copy.accent}
      </p>
      <div className="day-card__macros">
        <p className="day-card__macro">
          <b style={{ color: "var(--accent-protein)" }}>Б</b>
          <span>{waiting ? "—" : macroText(resolved.protein, resolved.proteinTarget)}</span>
        </p>
        <p className="day-card__macro">
          <b style={{ color: "var(--accent-fat)" }}>Ж</b>
          <span>{waiting ? "—" : macroText(resolved.fat, resolved.fatTarget)}</span>
        </p>
        <p className="day-card__macro">
          <b style={{ color: "var(--accent-carbs)" }}>У</b>
          <span>{waiting ? "—" : macroText(resolved.carbs, resolved.carbsTarget)}</span>
        </p>
      </div>
      <p className="day-card__water">
        Вода{" "}
        {waiting || resolved.waterTarget <= 0
          ? "—"
          : formatWaterOf(resolved.waterMl, resolved.waterTarget)}
      </p>
      <div className="day-card__action">{copy.showAction ? action : null}</div>
    </section>
  );
}
