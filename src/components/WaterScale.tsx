"use client";

import { WATER_HABIT_DAY_ML } from "@/lib/water-target";
import { waterHabitCaption, waterScaleMarks } from "@/lib/water-scale";

export function WaterScale({
  totalMl,
  targetMl,
  habitMl = WATER_HABIT_DAY_ML,
}: {
  totalMl: number;
  targetMl: number;
  habitMl?: number;
}) {
  const marks = waterScaleMarks(totalMl, targetMl, habitMl);
  const caption = waterHabitCaption(totalMl, targetMl, habitMl);
  return (
    <div className="mt-2">
      <div
        className="relative h-2 rounded-full bg-[var(--accent-water-soft)]"
        role="img"
        aria-label={
          caption ??
          `Шкала: ${totalMl} из ${targetMl} мл. Привычка с ${habitMl} мл, цель отдельно.`
        }
      >
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-[var(--accent-water)]"
          style={{ width: `${marks.fillPct}%` }}
        />
        <span
          className="absolute top-1/2 h-4 w-0.5 -translate-y-1/2 bg-[var(--accent-ink)]"
          style={{ left: `${marks.habitPct}%` }}
          title="День засчитан"
        />
        <span
          className="absolute top-1/2 h-4 w-0.5 -translate-y-1/2 bg-[var(--chart-line)]"
          style={{ left: `${marks.goalPct}%` }}
          title="Цель"
        />
      </div>
      <div className="mt-1 flex justify-between text-[length:var(--type-caption-size)] text-[var(--muted)]">
        <span>День засчитан</span>
        <span>Цель</span>
      </div>
      {caption ? (
        <p className="mt-1 text-xs text-[var(--muted-strong)]" data-testid="water-habit-caption">
          {caption}
        </p>
      ) : null}
    </div>
  );
}
