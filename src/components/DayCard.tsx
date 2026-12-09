"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useOptionalRationDay } from "@/components/RationDayProvider";
import { useCalmPrefs } from "@/components/use-calm-prefs";
import { buildDayCardCopy, resolveDayCalorieGoal, formatKcalCount } from "@/lib/day-card";
import { energyAria, energyBand } from "@/lib/energy-display";
import { formatDateWords } from "@/lib/dates";
import { isHolidayBufferOn } from "@/lib/holiday-buffer";
import {
  CALORIE_RING_RADIUS,
  CALORIE_RING_STROKE,
  calorieRing,
  calorieRingDash,
  nutrientFillRatio,
} from "@/lib/home-screen";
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
  return `${shown} / ${formatKcalCount(target)} г`;
}

const MACROS = [
  { key: "protein", label: "Белки" },
  { key: "fat", label: "Жиры" },
  { key: "carbs", label: "Углеводы" },
] as const;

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
  const { hideNumbers } = useCalmPrefs();
  const [showNumbers, setShowNumbers] = useState(false);
  const quiet = hideNumbers && !showNumbers;
  const band = energyBand({
    eaten: waiting ? 0 : resolved.calories,
    target: waiting ? null : resolved.calorieTarget,
  });
  const ring = calorieRing(waiting ? 0 : resolved.calories, waiting ? null : resolved.calorieTarget);
  const dash = calorieRingDash(ring.ratio);
  const prevOffset = useRef<number | null>(null);
  const [motion, setMotion] = useState<{ from: number; to: number; key: number } | null>(null);

  useEffect(() => {
    const next = dash.offset;
    const prev = prevOffset.current;
    prevOffset.current = next;
    if (prev == null || prev === next) return;
    setMotion((current) => ({ from: prev, to: next, key: (current?.key ?? 0) + 1 }));
  }, [dash.offset]);

  const macros = [
    { ...MACROS[0], value: resolved.protein, target: resolved.proteinTarget },
    { ...MACROS[1], value: resolved.fat, target: resolved.fatTarget },
    { ...MACROS[2], value: resolved.carbs, target: resolved.carbsTarget },
  ];

  return (
    <section className="day-card" data-testid="day-card" aria-label={copy.eyebrow} aria-busy={waiting}>
      <span className="day-card__glow" aria-hidden />
      <div className="day-card__top">
        <div
          className="day-card__ring"
          role="img"
          aria-label={waiting ? "Считаем день" : quiet ? energyAria(resolved.calories, band.word) : ring.ariaLabel}
        >
          <svg viewBox="0 0 140 140" aria-hidden>
            <circle
              cx="70"
              cy="70"
              r={CALORIE_RING_RADIUS}
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth={CALORIE_RING_STROKE}
            />
            <circle
              key={motion?.key ?? "still"}
              className={motion ? "cv-anim-ring" : undefined}
              cx="70"
              cy="70"
              r={CALORIE_RING_RADIUS}
              fill="none"
              stroke={ring.over ? "var(--accent-streak-tone)" : "var(--on-hero)"}
              strokeWidth={CALORIE_RING_STROKE}
              strokeLinecap="round"
              style={{
                strokeDasharray: dash.circumference,
                strokeDashoffset: dash.offset,
                ["--ring-from" as string]: motion?.from ?? dash.offset,
                ["--ring-to" as string]: motion?.to ?? dash.offset,
              }}
              onAnimationEnd={() => setMotion(null)}
            />
          </svg>
          <button
            type="button"
            className="day-card__ring-copy min-h-11 border-0 bg-transparent p-0 text-inherit"
            data-tone={quiet ? band.tone : undefined}
            onClick={() => {
              if (quiet) setShowNumbers(true);
            }}
          >
            <span className="day-card__ring-caption">{waiting ? "ккал" : quiet ? "тарелка" : ring.caption}</span>
            <span className="ds-number-xl day-card__ring-value" data-testid="day-card-ring-value">
              {waiting ? "—" : quiet ? band.word : ring.value}
            </span>
          </button>
        </div>
        <div className="day-card__side">
          <p className="day-card__kcal">
            <span className="day-card__eaten-label">Съедено</span>
            <span className="day-card__eaten" data-testid="day-card-eaten">
              {waiting ? "—" : quiet ? band.word : copy.eatenText}
            </span>
            <span className="day-card__slash">{quiet ? "" : "/"}</span>
            <span className="day-card__goal-label">{quiet ? "" : "из"}</span>
            <span className="day-card__goal" data-testid="day-card-goal">
              {waiting ? "—" : quiet ? "" : copy.goalText}
            </span>
            <span className="day-card__unit">{quiet ? "" : "ккал"}</span>
          </p>
          {waiting || quiet || copy.accent ? (
            <p className="day-card__accent" data-variant={copy.variant}>
              {waiting ? "Считаем день" : quiet ? "число — по тапу" : copy.accent}
            </p>
          ) : null}
        </div>
      </div>
      <div className="day-card__macros">
        {macros.map((macro) => (
          <p key={macro.key} className="day-card__macro">
            <b>{macro.label}</b>
            <span className="day-card__bar" aria-hidden>
              <i style={{ transform: `scaleX(${waiting ? 0 : nutrientFillRatio(macro.value, macro.target)})` }} />
            </span>
            <span aria-label={waiting ? undefined : macroText(macro.value, macro.target)}>
              {waiting ? "—" : quiet ? "···" : macroText(macro.value, macro.target)}
            </span>
          </p>
        ))}
      </div>
      <div className="day-card__action">{copy.showAction ? action : null}</div>
    </section>
  );
}
