"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useOptionalRationDay } from "@/components/RationDayProvider";
import {
  formatDateShort,
  mondayOfWeek,
  shiftDateKey,
  weekdayShort,
} from "@/lib/dates";
import {
  HOLIDAY_BUFFER_FACTOR,
  applyHolidayBuffer,
  isHolidayBufferOn,
  setHolidayBuffer,
} from "@/lib/holiday-buffer";
import { withBasePath } from "@/lib/paths";
import { buildWeekSummary } from "@/lib/stats-insights";
import { withDateQuery } from "@/lib/use-selected-date";

type DayRow = {
  date: string;
  calories: number;
};

type WeeklyPlanProps = {
  selectedDate: string;
  /** Today’s date key — used to disable navigating past the current week. */
  today?: string;
  refreshKey?: number;
  onSelectDate?: (date: string) => void;
  /** Shift Plan hub week (±7 / jump to this week). Stays on /plan. */
  onWeekNavigate?: (date: string) => void;
  compact?: boolean;
  /** Show compact holiday buffer switch in the header (today only). */
  showHolidayToggle?: boolean;
  onHolidayChange?: () => void;
  /** Link to /plan hub — hide when already on Plan (Weekly OS polish). */
  showPlanLink?: boolean;
  /** D4: sit inside plan-week scene — no outer card chrome. */
  embedded?: boolean;
};

export function WeeklyPlan({
  selectedDate,
  today,
  refreshKey = 0,
  onSelectDate,
  onWeekNavigate,
  compact = false,
  showHolidayToggle = false,
  onHolidayChange,
  showPlanLink = true,
  embedded = false,
}: WeeklyPlanProps) {
  const day = useOptionalRationDay();
  const [days, setDays] = useState<DayRow[]>([]);
  const [target, setTarget] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [holidayOn, setHolidayOn] = useState(false);

  const weekStart = mondayOfWeek(selectedDate);
  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => shiftDateKey(weekStart, i)),
    [weekStart],
  );
  const weekEnd = weekDates[6]!;
  const thisWeekStart = today ? mondayOfWeek(today) : null;
  const canGoNext = thisWeekStart == null || weekStart < thisWeekStart;
  const isThisWeek = thisWeekStart != null && weekStart === thisWeekStart;

  const applyWeek = useCallback(
    (weekDays: DayRow[], calorieTarget: number | null | undefined) => {
      const byDate = new Map(weekDays.map((d) => [d.date, d.calories]));
      setDays(
        weekDates.map((date) => ({
          date,
          calories: byDate.get(date) ?? 0,
        })),
      );
      setTarget(
        typeof calorieTarget === "number" && calorieTarget > 0 ? calorieTarget : null,
      );
      setLoading(false);
    },
    [weekDates],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await fetch(
        withBasePath(`/api/stats?period=week&end=${encodeURIComponent(weekEnd)}`),
        { cache: "no-store" },
      );
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        days?: DayRow[];
        calorieTarget?: number | null;
      };
      applyWeek(data.days ?? [], data.calorieTarget);
    } catch {
      // non-critical
    } finally {
      setLoading(false);
    }
  }, [weekEnd, applyWeek]);

  useEffect(() => {
    const weekPayload = day?.data?.week;
    if (weekPayload?.days?.length) {
      const byDate = new Map(weekPayload.days.map((d) => [d.date, d.calories]));
      const overlaps = weekDates.some((date) => byDate.has(date));
      if (overlaps) {
        applyWeek(weekPayload.days, weekPayload.calorieTarget);
        return;
      }
    }

    if (day && day.date === selectedDate && day.loading) {
      setLoading(true);
      return;
    }

    void load();
  }, [applyWeek, day, load, selectedDate, weekDates, refreshKey]);

  useEffect(() => {
    setHolidayOn(isHolidayBufferOn(selectedDate));
  }, [selectedDate, refreshKey]);

  const effectiveTarget =
    target != null ? applyHolidayBuffer(target, holidayOn) : null;
  const holidayPct = Math.round((HOLIDAY_BUFFER_FACTOR - 1) * 100);

  const weekSummary = useMemo(
    () => (!compact && days.length > 0 ? buildWeekSummary(days, effectiveTarget ?? target) : null),
    [compact, days, effectiveTarget, target],
  );

  const weekHeadline = useMemo(() => {
    if (!weekSummary) return null;
    const best =
      weekSummary.bestDay != null
        ? ` · лучший ${weekdayShort(weekSummary.bestDay.date)}`
        : "";
    return `${weekSummary.headline}${best}`;
  }, [weekSummary]);

  const shellClass = compact || embedded ? "overflow-hidden" : "card overflow-hidden";
  const padClass = compact ? "pb-1.5" : embedded ? "px-4 pb-1 pt-4 md:px-5" : "px-4 py-3 md:px-5";

  return (
    <section className={shellClass}>
      <div className={`flex items-start justify-between gap-2 ${padClass}`}>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <p
              className={
                compact
                  ? "text-sm font-semibold text-[var(--foreground)]"
                  : embedded
                    ? "font-display text-xl font-semibold tracking-tight text-[var(--foreground)] md:text-2xl"
                    : "font-display font-semibold text-[var(--foreground)]"
              }
            >
              {compact ? "Неделя" : embedded ? "Неделя" : "План недели"}
            </p>
            {showPlanLink ? (
              <Link
                href={withDateQuery("/plan", selectedDate)}
                className={`font-semibold text-[var(--accent-ink)] underline-offset-2 hover:underline ${
                  compact ? "text-[length:var(--type-caption-size)] text-[var(--muted)] hover:text-[var(--accent-ink)]" : "text-xs"
                }`}
              >
                {compact ? "открыть план" : "Подробнее →"}
              </Link>
            ) : null}
          </div>
          {compact ? (
            effectiveTarget ? (
              <p className="mt-0.5 text-[length:var(--type-caption-size)] text-[var(--muted)]">
                норма {effectiveTarget} ккал
                {holidayOn ? " · праздн." : ""}
              </p>
            ) : null
          ) : weekHeadline ? (
            <p className="mt-0.5 text-xs leading-snug text-[var(--muted)]">{weekHeadline}</p>
          ) : (
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              Цель vs факт по дням
              {effectiveTarget ? ` · норма ${effectiveTarget} ккал` : ""}
              {holidayOn ? " · праздничный запас" : ""}
            </p>
          )}
        </div>
        {showHolidayToggle ? (
          <label className="flex shrink-0 cursor-pointer items-center gap-2 pl-2">
            <span className="text-right leading-tight">
              <span className="block text-xs font-semibold text-[var(--muted-strong)]">Праздничный запас</span>
              <span className="block text-[length:var(--type-caption-size)] text-[var(--muted)]">+{holidayPct}% к норме</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={holidayOn}
              aria-label={`Праздничный запас +${holidayPct}% к норме`}
              className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                holidayOn ? "bg-[var(--accent)]" : "bg-[var(--accent-soft)]"
              }`}
              onClick={() => {
                const next = !holidayOn;
                setHolidayBuffer(selectedDate, next);
                setHolidayOn(next);
                onHolidayChange?.();
              }}
            >
              <span
                className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${
                  holidayOn ? "translate-x-5" : ""
                }`}
              />
            </button>
          </label>
        ) : null}
      </div>

      {!compact && onWeekNavigate ? (
        <div className="flex items-center justify-center gap-1 px-3 pb-2 md:px-4">
          <button
            type="button"
            className="btn-quiet min-h-8 px-2.5 text-xs font-semibold text-[var(--muted-strong)]"
            aria-label="Предыдущая неделя"
            onClick={() => onWeekNavigate(shiftDateKey(selectedDate, -7))}
          >
            ← неделя
          </button>
          <button
            type="button"
            className={`btn-quiet min-h-8 px-2.5 text-xs font-semibold ${
              isThisWeek ? "text-[var(--accent-ink)]" : "text-[var(--muted-strong)]"
            }`}
            disabled={isThisWeek || !today}
            aria-label="Текущая неделя"
            onClick={() => {
              if (today) onWeekNavigate(today);
            }}
          >
            эта
          </button>
          <button
            type="button"
            className={`btn-quiet min-h-8 px-2.5 text-xs font-semibold ${
              canGoNext ? "text-[var(--muted-strong)]" : "cursor-not-allowed text-[var(--muted)]"
            }`}
            disabled={!canGoNext}
            aria-label="Следующая неделя"
            onClick={() => {
              if (!canGoNext) return;
              onWeekNavigate(shiftDateKey(selectedDate, 7));
            }}
          >
            →
          </button>
        </div>
      ) : null}

      {loading && days.length === 0 ? (
        <p className={`text-sm text-[var(--muted)] ${compact ? "" : "px-4 pb-4 md:px-5"}`}>
          Загружаем неделю…
        </p>
      ) : (
        <div className={`grid grid-cols-7 gap-1.5 ${compact ? "pt-1" : "px-3 pb-4 md:px-4"}`}>
          {days.map((dayRow) => {
            const pct =
              effectiveTarget && effectiveTarget > 0
                ? Math.min(130, Math.round((dayRow.calories / effectiveTarget) * 100))
                : dayRow.calories > 0
                  ? 100
                  : 0;
            const selected = dayRow.date === selectedDate;
            const over = effectiveTarget != null && dayRow.calories > effectiveTarget * 1.05;
            const barH = Math.max(4, Math.round((Math.min(100, pct) / 100) * 40));

            return (
              <button
                key={dayRow.date}
                type="button"
                className={`flex flex-col items-center gap-1 rounded-xl px-0.5 py-1.5 transition-colors ${
                  selected ? "bg-[var(--accent-soft)]/50 ring-1 ring-[var(--accent)]/30" : "hover:bg-[var(--surface-mist)]"
                }`}
                onClick={() => onSelectDate?.(dayRow.date)}
                aria-label={`${weekdayShort(dayRow.date)} ${formatDateShort(dayRow.date)}: ${dayRow.calories} ккал`}
              >
                <span className="text-[0.65rem] font-semibold uppercase text-[var(--muted)]">
                  {weekdayShort(dayRow.date)}
                </span>
                <div className="flex h-10 w-full items-end justify-center">
                  <div
                    className={`w-3 rounded-t-sm ${
                      over ? "bg-rose-400" : dayRow.calories > 0 ? "bg-[var(--accent-soft)]/500" : "bg-[var(--surface-mist)]"
                    }`}
                    style={{ height: `${barH}px` }}
                  />
                </div>
                <span
                  className={`text-[0.65rem] font-semibold tabular-nums ${
                    over ? "text-rose-600" : "text-[var(--muted-strong)]"
                  }`}
                >
                  {dayRow.calories > 0 ? dayRow.calories : "—"}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
