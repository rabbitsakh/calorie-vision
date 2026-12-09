"use client";

import Link from "next/link";
import { ChartFrame } from "@/components/ChartFrame";
import { MyPathSection } from "@/components/MyPathSection";
import { SceneSkeleton } from "@/components/SceneSkeleton";
import { StreakGlyph } from "@/components/StreakIcon";
import { ShoppingListPanel } from "@/components/ShoppingListPanel";
import dynamic from "next/dynamic";
import { WeeklyPlan } from "@/components/WeeklyPlan";
import { WeeklyReportCard } from "@/components/WeeklyReportCard";
const StatsBarChart = dynamic(() => import("@/components/StatsBarChart").then((mod) => mod.StatsBarChart));
const WeightForecastCard = dynamic(() =>
  import("@/components/WeightForecastCard").then((mod) => mod.WeightForecastCard),
);
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useCalmPrefs } from "@/components/use-calm-prefs";
import { energyAria, energyBand } from "@/lib/energy-display";
import { formatDateShort, getMonthGrid, parseDateInput, shiftDateKey, toDateKeyTz } from "@/lib/dates";
import type { CorrelationInsight } from "@/lib/correlation-insights";
import { decodeHtmlEntities } from "@/lib/html-text";
import { withBasePath } from "@/lib/paths";
import { friendlyError, OFFLINE_SHOW_LATER } from "@/lib/read-api-json";
import { assistantWeekLink } from "@/lib/push-deeplink";
import { withDateQuery } from "@/lib/use-selected-date";
import { pluralDays } from "@/lib/russian-text";
import { axisLabelIndices, chartRange, sparseValueLabelIndices, yAxisTicks } from "@/lib/stats-chart-layout";
import {
  countDaysInCalorieGoal,
  threeAxisLabelIndices,
  weightChangeBadge,
} from "@/lib/juicy-progress";
import { weightTrendDeltaKg } from "@/lib/weight-entries";
import { formatWaterOf } from "@/lib/water-display";
import { formatWorkoutMinutes, summarizeWorkoutPeriod } from "@/lib/workouts/period-summary";
import { useTimezone } from "@/lib/use-timezone";
import { HEATMAP_TONE_CLASS, heatmapCellTone } from "@/lib/stats-heatmap";
import {
  buildPrimaryStatsInsight,
  buildWeekSummary,
  type CorridorStreakAlert,
  type PrimaryStatsInsight,
} from "@/lib/stats-insights";

type StatsDay = {
  date: string;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  fiber?: number;
  sugar?: number;
  weightKg: number | null;
};

type StatsResponse = {
  period: "week" | "month" | "quarter";
  days: StatsDay[];
  calorieTarget: number | null;
  proteinTarget?: number | null;
  avgProtein?: number;
  fiberTarget?: number | null;
  sugarTarget?: number | null;
  waterTarget?: number | null;
  avgFiber?: number;
  avgSugar?: number;
  avgWaterMl?: number;
  hourlyCalories: number[];
  moodInsight?: string | null;
  correlationInsight?: CorrelationInsight | null;
  corridorAlert?: CorridorStreakAlert | null;
  weekOverWeek?: {
    thisWeek: { start: string; end: string; avgCalories: number; totalCalories: number; daysLogged: number };
    prevWeek: { start: string; end: string; avgCalories: number; totalCalories: number; daysLogged: number };
    deltaAvgCalories: number | null;
    deltaPct: number | null;
  };
  topFoods: Array<{ dishName: string; count: number; avgCalories: number }>;
  summary: {
    avgCalories: number;
    totalMealDays: number;
    weightChangeKg: number | null;
    firstWeightKg: number | null;
    lastWeightKg: number | null;
    daysWithWeight: number;
  };
  error?: string;
};

type StatsViewProps = {
  endDate: string;
};

// ── helpers ──────────────────────────────────────────────────────────────────

/** Shared chrome for stats chart cards: title + optional right meta + optional under-line. */
function StatsSectionHeader({
  title,
  meta,
  under,
}: {
  title: string;
  meta?: ReactNode;
  under?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="text-lg font-bold text-[var(--foreground)]">{title}</h2>
        {meta ? (
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted-strong)]">{meta}</div>
        ) : null}
      </div>
      {under ? <div className="text-xs text-[var(--muted)]">{under}</div> : null}
    </div>
  );
}

/** Day number for dense axes; full short date only when there is room. */
function formatAxisDate(dateKey: string, compact: boolean): string {
  if (!compact) return formatDateShort(dateKey);
  const short = formatDateShort(dateKey);
  const day = short.match(/\d+/)?.[0];
  return day ?? short;
}

function formatChartValue(value: number, key: "calories" | "weightKg"): string {
  if (key === "weightKg") return Number.isInteger(value) ? String(value) : value.toFixed(1);
  return String(Math.round(value));
}

// ── WeightLineChart ───────────────────────────────────────────────────────────

function WeightLineChart({
  days,
  period,
  goalKg = null,
  animate = false,
}: {
  days: StatsDay[];
  period: "week" | "month" | "quarter";
  goalKg?: number | null;
  animate?: boolean;
}) {
  void period;
  const points = days
    .map((d, i) => ({ index: i, date: d.date, value: d.weightKg }))
    .filter((p): p is { index: number; date: string; value: number } => p.value !== null && p.value > 0);

  const minDaysForTrend = 3;
  if (points.length < minDaysForTrend) {
    const need = minDaysForTrend - points.length;
    return (
      <p className="py-6 text-center text-sm text-[var(--muted)]">
        {points.length === 0
          ? `Пока нет измерений — добавьте ${minDaysForTrend} ${pluralDays(minDaysForTrend)}, чтобы увидеть тренд.`
          : `Мало данных для графика — добавьте ещё ${need} ${pluralDays(need)}.`}
      </p>
    );
  }

  const plotHeight = 120;
  const plotWidth = 100;
  const weights = points.map((p) => p.value);
  const ranged = goalKg != null && goalKg > 0 ? [...weights, goalKg] : weights;
  const { min, max } = chartRange(ranged);
  const span = Math.max(max - min, 0.1);
  const ticks = yAxisTicks(min, max);
  const totalDays = days.length;
  // Keep first/last points inset so value labels are not clipped by the card edge.
  const xPadPct = 6;

  function xPct(i: number) {
    if (totalDays <= 1) return 50;
    const t = i / (totalDays - 1);
    return xPadPct + t * (100 - xPadPct * 2);
  }
  function yPct(v: number) {
    return ((max - v) / span) * 100;
  }
  function labelAnchor(x: number): "start" | "center" | "end" {
    if (x <= 14) return "start";
    if (x >= 86) return "end";
    return "center";
  }

  const svgPoints = points.map((p) => `${xPct(p.index)},${yPct(p.value)}`).join(" ");

  function rollingAvg(window = 7) {
    return points.map((p) => {
      const slice = points.filter((q) => q.index >= p.index - window + 1 && q.index <= p.index);
      const avg = slice.reduce((s, q) => s + q.value, 0) / slice.length;
      return { index: p.index, avg: Math.round(avg * 10) / 10 };
    });
  }
  const avgPoints = points.length >= 3 ? rollingAvg() : null;
  const xLabels = new Set(threeAxisLabelIndices(days.length));
  const compactAxis = days.length > 5;
  const maxValueLabels = period === "week" ? 4 : period === "month" ? 3 : 2;
  const valueLabelIdx = sparseValueLabelIndices(points, maxValueLabels);

  const weightPoints = points.map((point) => ({
    label: formatDateShort(point.date),
    value: `${formatChartValue(point.value, "weightKg")} кг`,
  }));

  return (
    <ChartFrame title="Вес" points={weightPoints}>
    <div className="flex flex-col gap-2">
      <div className="flex gap-2 sm:gap-3">
        {/* Y-axis */}
        <div
          className="relative shrink-0 text-right text-xs font-medium text-[var(--muted)]"
          style={{ height: plotHeight, width: "2.75rem" }}
          aria-hidden="true"
        >
          {ticks.map((tick, i) => (
            <span
              key={`${tick}-${i}`}
              className="absolute right-0 -translate-y-1/2 leading-none"
              style={{ top: `${(i / (ticks.length - 1)) * 100}%` }}
            >
              {formatChartValue(tick, "weightKg")}
            </span>
          ))}
        </div>

        {/* Plot */}
        <div className="min-w-0 flex-1 overflow-hidden border-l border-[var(--border-quiet)] pl-2 sm:pl-3">
          <div className="relative overflow-visible" style={{ height: plotHeight }}>
            {ticks.map((tick, i) => (
              <div
                key={`grid-${i}`}
                className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-[var(--border-hairline)]"
                style={{ top: `${(i / (ticks.length - 1)) * 100}%` }}
              />
            ))}

            <svg
              className="absolute inset-0 h-full w-full overflow-visible"
              viewBox={`0 0 ${plotWidth} 100`}
              preserveAspectRatio="none"
              aria-hidden
            >
              <defs>
                <linearGradient id="d3-weight-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
                </linearGradient>
              </defs>
              <polygon
                points={`${xPct(points[0]!.index)},100 ${svgPoints} ${xPct(points[points.length - 1]!.index)},100`}
                fill="url(#d3-weight-fill)"
              />
              {goalKg != null && goalKg > 0 ? (
                <line
                  x1={xPadPct}
                  x2={100 - xPadPct}
                  y1={yPct(goalKg)}
                  y2={yPct(goalKg)}
                  stroke="var(--muted)"
                  strokeOpacity="0.6"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                  vectorEffect="non-scaling-stroke"
                />
              ) : null}
              {avgPoints ? (
                <polyline
                  points={avgPoints.map((p) => `${xPct(p.index)},${yPct(p.avg)}`).join(" ")}
                  fill="none"
                  stroke="var(--muted)"
                  strokeOpacity="0.55"
                  strokeWidth="1.5"
                  vectorEffect="non-scaling-stroke"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ) : null}
              <polyline
                points={svgPoints}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="3"
                vectorEffect="non-scaling-stroke"
                strokeLinejoin="round"
                strokeLinecap="round"
                pathLength={1}
                strokeDasharray={1}
                className={animate ? "cv-line-draw" : undefined}
              />
            </svg>

            {/* Dots + edge-aware value labels */}
            {points.map((p, pointIndex) => {
              const showLabel = valueLabelIdx.has(p.index);
              const x = xPct(p.index);
              const y = yPct(p.value);
              const anchor = labelAnchor(x);
              const labelBelow = y < 18;
              const last = pointIndex === points.length - 1;
              return (
                <div
                  key={p.date}
                  className="absolute -translate-x-1/2 -translate-y-1/2"
                  style={{ left: `${x}%`, top: `${y}%` }}
                >
                  <div
                    className={
                      last
                        ? "h-3 w-3 rounded-full border-2 border-[var(--card)] bg-[var(--accent)]"
                        : "h-1.5 w-1.5 rounded-full bg-[var(--accent)]"
                    }
                    title={`${formatDateShort(p.date)}: ${p.value} кг`}
                  />
                  {showLabel ? (
                    <span
                      className="absolute z-10 whitespace-nowrap rounded bg-white/95 px-0.5 text-center text-[length:var(--type-caption-size)] font-semibold leading-none text-[var(--muted-strong)] shadow-sm sm:text-xs"
                      style={{
                        ...(labelBelow
                          ? { top: "14px" }
                          : { bottom: "14px" }),
                        ...(anchor === "start"
                          ? { left: 0 }
                          : anchor === "end"
                            ? { right: 0 }
                            : { left: "50%", transform: "translateX(-50%)" }),
                      }}
                    >
                      {formatChartValue(p.value, "weightKg")}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>

          {/* X-axis — fixed h-4 slot (same baseline as TimingChart / MacroChart) */}
          <div className="mt-1 flex overflow-hidden" aria-hidden="true">
            {days.map((day, index) => {
              const show = xLabels.has(index);
              return (
                <div
                  key={day.date}
                  className="flex h-4 min-w-0 flex-1 shrink-0 items-center justify-center overflow-hidden"
                >
                  {show ? (
                    <span className="block w-full truncate text-center text-[length:var(--type-caption-size)] font-medium leading-none text-[var(--muted)] sm:text-xs">
                      {formatAxisDate(day.date, compactAxis && index !== 0 && index !== days.length - 1)}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Legend — below chart, full width */}
      {avgPoints ? (
        <div className="flex items-center gap-4 pl-[3.25rem] text-xs text-[var(--muted)]">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-[3px] w-6 rounded bg-[var(--accent)]" />
            Измерения
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-6 rounded bg-[var(--muted)]" />
            7‑дневное среднее
          </span>
        </div>
      ) : null}
    </div>
    </ChartFrame>
  );
}

// ── MacroChart ────────────────────────────────────────────────────────────────

function MacroChart({
  days,
  period,
}: {
  days: StatsDay[];
  period: "week" | "month" | "quarter";
}) {
  const hasData = days.some((d) => d.protein > 0 || d.fat > 0 || d.carbs > 0);
  if (!hasData) return <p className="py-4 text-center text-sm text-[var(--muted)]">Нет данных о БЖУ за период</p>;

  const maxTotal = Math.max(...days.map((d) => d.protein + d.fat + d.carbs), 1);
  const xLabels = axisLabelIndices(days.length, period);
  const compactAxis = days.length > 5;

  return (
    <ChartFrame
      title="БЖУ"
      points={days.map((day) => ({
        label: formatDateShort(day.date),
        value: `Б ${Math.round(day.protein)} · Ж ${Math.round(day.fat)} · У ${Math.round(day.carbs)}`,
      }))}
    >
    <div className="flex flex-col gap-2">
      <div className="flex gap-3 text-xs text-[var(--muted-strong)]">
        {[{ label: "Белки", color: "bg-[var(--accent)]" }, { label: "Жиры", color: "bg-amber-400" }, { label: "Углеводы", color: "bg-[var(--accent-carbs)]" }].map((m) => (
          <span key={m.label} className="flex items-center gap-1">
            <span className={`h-2.5 w-2.5 rounded-sm ${m.color}`} />
            {m.label}
          </span>
        ))}
      </div>
      <div className="flex gap-px overflow-hidden sm:gap-0.5">
        {days.map((day, index) => {
          const total = day.protein + day.fat + day.carbs;
          const show = xLabels.has(index);
          const barH = total > 0 ? Math.max(4, Math.round((total / maxTotal) * 100)) : 0;
          return (
            <div key={day.date} className="flex min-w-0 flex-1 flex-col items-center overflow-hidden">
              <div className="flex w-full flex-col justify-end overflow-hidden rounded-t-sm" style={{ height: "80px" }}>
                {total > 0 ? (
                  <div className="w-full overflow-hidden" style={{ height: `${barH}%` }} title={`Б ${day.protein}г · Ж ${day.fat}г · У ${day.carbs}г · клетчатка ${day.fiber ?? 0} г · сахар ${day.sugar ?? 0} г`}>
                    <div style={{ height: `${(day.protein / total) * 100}%` }} className="bg-[var(--accent)]" />
                    <div style={{ height: `${(day.fat / total) * 100}%` }} className="bg-amber-400" />
                    <div style={{ height: `${(day.carbs / total) * 100}%` }} className="bg-[var(--accent-carbs)]" />
                  </div>
                ) : (
                  <div className="h-0.5 w-full rounded bg-[var(--accent-soft)]" />
                )}
              </div>
              <div className="flex h-4 w-full shrink-0 items-center justify-center">
                {show ? (
                  <span className="block w-full truncate text-center text-[length:var(--type-caption-size)] font-medium leading-none text-[var(--muted)] sm:text-xs">
                    {formatAxisDate(day.date, compactAxis && index !== 0 && index !== days.length - 1)}
                  </span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
    </ChartFrame>
  );
}

// ── TimingChart ───────────────────────────────────────────────────────────────

function TimingChart({ hourlyCalories }: { hourlyCalories: number[] }) {
  const maxVal = Math.max(...hourlyCalories, 1);
  const LABELS = ["00", "04", "08", "12", "16", "20"];
  return (
    <div className="flex gap-px overflow-hidden sm:gap-0.5">
      {hourlyCalories.map((val, hour) => {
        const h = Math.max(0, Math.round((val / maxVal) * 100));
        const show = hour % 4 === 0;
        return (
          <div key={hour} className="flex min-w-0 flex-1 flex-col items-center overflow-hidden">
            <div className="flex w-full flex-col justify-end" style={{ height: "64px" }}>
              {val > 0 ? (
                <div
                  className="w-full rounded-t-sm bg-[var(--accent)] opacity-80"
                  style={{ height: `${h}%` }}
                  title={`${String(hour).padStart(2, "0")}:00 — ${val} ккал`}
                />
              ) : (
                <div className="h-px w-full bg-[var(--accent-soft)]" />
              )}
            </div>
            {/* Fixed label slot so labeled columns don't lift bars (was items-end + uneven label height). */}
            <div className="flex h-4 w-full shrink-0 items-center justify-center">
              {show ? (
                <span className="truncate text-[length:var(--type-caption-size)] font-medium leading-none text-[var(--muted)] sm:text-xs">
                  {LABELS[Math.floor(hour / 4)]}
                </span>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── MonthHeatmap ──────────────────────────────────────────────────────────────

function QuietStatValue({ value, target }: { value: number; target: number | null }) {
  const { hideNumbers } = useCalmPrefs();
  const [open, setOpen] = useState(false);
  if (!hideNumbers || open) return <>{value}</>;
  const band = energyBand({ eaten: value, target });
  return (
    <button
      type="button"
      className="min-h-11 font-bold text-[var(--foreground)]"
      aria-label={energyAria(value, band.word)}
      onClick={() => setOpen(true)}
    >
      {band.word}
    </button>
  );
}

function MonthHeatmap({
  days,
  calorieTarget,
  endDate,
}: {
  days: StatsDay[];
  calorieTarget: number | null;
  endDate: string;
}) {
  const { hideNumbers } = useCalmPrefs();
  const end = parseDateInput(endDate);
  const year = end.getFullYear();
  const monthIndex = end.getMonth();
  const grid = getMonthGrid(year, monthIndex);
  const byDate = new Map(days.map((d) => [d.date, d.calories]));
  const weekdays = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"];

  return (
    <section className="stats-chart-block">
      <StatsSectionHeader
        title="Календарь калорий"
        under={
          hideNumbers
            ? "Дни относительно цели. Нажмите день, чтобы открыть рацион."
            : `Дни относительно цели${calorieTarget ? ` (${calorieTarget} ккал)` : ""}. Нажмите день, чтобы открыть рацион.`
        }
      />
      <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[length:var(--type-caption-size)] font-medium uppercase tracking-wide text-[var(--muted)] sm:text-xs">
        {weekdays.map((d) => (
          <div key={d}>{d}</div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {grid.map((dateKey, index) => {
          if (!dateKey) {
            return <div key={`empty-${index}`} className="aspect-square rounded-md" />;
          }
          const kcal = byDate.get(dateKey) ?? 0;
          const tone = heatmapCellTone(kcal, calorieTarget);
          const dayNum = Number(dateKey.slice(8, 10));
          return (
            <Link
              key={dateKey}
              href={withBasePath(withDateQuery("/ration", dateKey))}
              className={`flex aspect-square items-center justify-center rounded-md text-xs font-semibold transition-transform hover:scale-[1.04] hover:ring-2 hover:ring-[var(--accent-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${HEATMAP_TONE_CLASS[tone]}`}
              title={
                kcal > 0
                  ? `${formatDateShort(dateKey)}: ${kcal} ккал — открыть рацион`
                  : `${formatDateShort(dateKey)}: нет записей — открыть рацион`
              }
              aria-label={`Открыть рацион за ${formatDateShort(dateKey)}`}
            >
              {dayNum}
            </Link>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-xs text-[var(--muted)]">
        <span className="flex items-center gap-1.5">
          <span className={`inline-block h-3 w-3 rounded ${HEATMAP_TONE_CLASS.empty.split(" ")[0]}`} />
          нет данных
        </span>
        {calorieTarget ? (
          <>
            <span className="flex items-center gap-1.5">
              <span className={`inline-block h-3 w-3 rounded ${HEATMAP_TONE_CLASS.under.split(" ")[0]}`} />
              ниже цели
            </span>
            <span className="flex items-center gap-1.5">
              <span className={`inline-block h-3 w-3 rounded ${HEATMAP_TONE_CLASS.good.split(" ")[0]}`} />
              около цели
            </span>
            <span className="flex items-center gap-1.5">
              <span className={`inline-block h-3 w-3 rounded ${HEATMAP_TONE_CLASS.over.split(" ")[0]}`} />
              выше цели
            </span>
          </>
        ) : (
          <span className="flex items-center gap-1.5">
            <span className={`inline-block h-3 w-3 rounded ${HEATMAP_TONE_CLASS.logged.split(" ")[0]}`} />
            есть записи
          </span>
        )}
      </div>
    </section>
  );
}

// ── PrimaryInsightCard ────────────────────────────────────────────────────────

const INSIGHT_SCENE_CLASS: Record<PrimaryStatsInsight["tone"], string> = {
  amber: "day-hero--evening",
  sky: "day-hero--morning",
  teal: "day-hero--day",
  slate: "day-hero--night",
};

/** D6: insight as day scene — not a bordered tone tile. */
function PrimaryInsightCard({ insight }: { insight: PrimaryStatsInsight }) {
  const prefill = `${insight.title}. ${insight.body}${insight.detail ? ` (${insight.detail})` : ""}`.slice(
    0,
    400,
  );
  return (
    <section
      className={`day-hero day-hero--scene stats-insight-scene ${INSIGHT_SCENE_CLASS[insight.tone]}`}
      role="status"
      aria-label={insight.title}
    >
      <div className="day-hero-glow" aria-hidden />
      <div className="relative px-5 py-5 md:px-6 md:py-6">
        <p className="text-[0.72rem] font-semibold uppercase tracking-[0.22em] text-[var(--foreground)]">
          {insight.title}
        </p>
        <p className="stats-insight-body mt-2">
          {insight.body}
        </p>
        {insight.detail ? (
          <p className="mt-2 text-sm font-medium text-[var(--muted-strong)]">{insight.detail}</p>
        ) : null}
        <Link
          href={assistantWeekLink({
            prefill: `По статистике: ${prefill} Помоги спланировать следующую неделю: рацион + зал.`,
          })}
          className="btn btn-primary btn-compact mt-3"
        >
          Разобрать с AI
        </Link>
      </div>
    </section>
  );
}

// ── StatCard ──────────────────────────────────────────────────────────────────

function WeightProgressCard({
  days,
  period,
  goalKg,
  animate,
}: {
  days: StatsDay[];
  period: "week" | "month" | "quarter";
  goalKg: number | null;
  animate: boolean;
}) {
  const delta = weightTrendDeltaKg(days.map((day) => day.weightKg));
  const badge = weightChangeBadge(delta, period);
  const last = [...days].reverse().find((day) => day.weightKg != null && day.weightKg > 0)?.weightKg ?? null;
  return (
    <section
      className={`d3-card${animate ? " cv-anim-fade-up" : ""}`}
      style={animate ? { animationDelay: "80ms" } : undefined}
      aria-label="Вес"
      data-testid="weight-card"
    >
      <p className="ds-meta">Вес</p>
      {badge && last != null ? (
        <div className="d3-weight-head mt-1">
          <p className="d3-weight-value">
            <span className="ds-number-xl">{formatChartValue(last, "weightKg")}</span>
            <span className="d3-weight-unit">кг</span>
          </p>
          <span className={`d3-weight-badge ${badge.tone === "loss" ? "is-loss" : "is-neutral"}`}>{badge.text}</span>
        </div>
      ) : null}
      <div className="mt-3">
        <WeightLineChart days={days} period={period} goalKg={goalKg} animate={animate} />
      </div>
    </section>
  );
}

function ProgressTiles({
  streak,
  protein,
  daysInGoal,
  animate,
}: {
  streak: number | null;
  protein: number | null;
  daysInGoal: number | null;
  animate: boolean;
}) {
  const tiles = [
    { label: "Серия", value: streak != null ? String(streak) : "—", mark: "streak" as const },
    { label: "Белок в среднем", value: protein != null ? String(Math.round(protein)) : "—", mark: "protein" as const },
    { label: "Дни в цели", value: daysInGoal != null ? String(daysInGoal) : "—", mark: "goal" as const },
  ];
  return (
    <div className="d3-tiles">
      {tiles.map((tile, index) => (
        <div
          key={tile.label}
          className={`d3-tile${animate ? " cv-anim-fade-up" : ""}`}
          style={animate ? { animationDelay: `${120 + index * 40}ms` } : undefined}
        >
          {tile.mark === "streak" ? (
            <StreakGlyph streak={streak ?? 0} className="h-5 w-5" />
          ) : (
            <span aria-hidden className="text-sm font-bold text-[var(--accent-ink)]">
              {tile.mark === "protein" ? "Б" : "✓"}
            </span>
          )}
          <span className="ds-number-lg">{tile.value}</span>
          <span className="d3-tile-label">{tile.label}</span>
        </div>
      ))}
    </div>
  );
}

function StatCard({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: ReactNode;
  sub?: string;
  accent?: boolean;
}) {
  return (
    <div className={`stats-stat-tile ${accent ? "stats-stat-tile--accent" : ""}`}>
      <div className="text-xs uppercase tracking-wide text-[var(--muted)]">{label}</div>
      <div className={`mt-1 text-2xl font-bold ${accent ? "text-[var(--accent)]" : "text-[var(--foreground)]"}`}>{value}</div>
      {sub ? <div className="mt-0.5 text-xs text-[var(--muted)]">{sub}</div> : null}
    </div>
  );
}

// ── StatsView ─────────────────────────────────────────────────────────────────

function WorkoutPeriodBlock({
  gymSignal,
  endDate,
}: {
  gymSignal: {
    sessionCount: number;
    tonnage: number;
    minutes: number;
  } | null;
  endDate: string;
}) {
  return (
    <section className="stats-chart-block" data-testid="workout-period">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[length:var(--type-caption-size)] font-semibold uppercase tracking-wide text-[var(--muted)]">
          Тренировки за период
        </p>
        <Link
          href={withDateQuery("/workouts", endDate)}
          className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-[var(--accent-ink)] underline-offset-2 hover:underline"
        >
          Открыть зал
        </Link>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <StatCard label="Тренировки" value={String(gymSignal?.sessionCount ?? 0)} />
        <StatCard label="Время" value={formatWorkoutMinutes(gymSignal?.minutes ?? 0)} />
        <StatCard
          label="Тоннаж"
          value={gymSignal && gymSignal.tonnage > 0 ? `${gymSignal.tonnage}` : "—"}
          sub={gymSignal && gymSignal.tonnage > 0 ? "кг" : undefined}
        />
      </div>
    </section>
  );
}

export function StatsView({ endDate }: StatsViewProps) {
  const timezone = useTimezone();
  const { hideNumbers } = useCalmPrefs();
  const today = toDateKeyTz(new Date(), timezone);
  const [period, setPeriod] = useState<"week" | "month" | "quarter">("week");
  const [weekShift, setWeekShift] = useState(0);
  const [data, setData] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [photoBackfillBusy, setPhotoBackfillBusy] = useState(false);
  const [photoBackfillMsg, setPhotoBackfillMsg] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  /** Wave 3: first fold = insight + calories; WoW / macros / weight behind this. */
  const [chartsOpen, setChartsOpen] = useState(false);
  const [goalKg, setGoalKg] = useState<number | null>(null);
  const [streakDays, setStreakDays] = useState<number | null>(null);
  const [animateCharts, setAnimateCharts] = useState(true);
  const [gymSignal, setGymSignal] = useState<{
    sessionCount: number;
    tonnage: number;
    minutes: number;
    cardioKm: number;
    prCount: number;
  } | null>(null);
  const reportEnd = shiftDateKey(endDate, -7 * weekShift);

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch(withBasePath(`/api/stats?period=${period}&end=${endDate}`));
      const payload = (await resp.json()) as StatsResponse;
      if (!resp.ok) throw new Error(payload.error ?? "Не удалось загрузить статистику");
      setData(payload);
    } catch (err) {
      setError(friendlyError(err, "Ошибка загрузки", OFFLINE_SHOW_LATER));
    } finally {
      setLoading(false);
    }
  }, [endDate, period]);

  useEffect(() => { void loadStats(); }, [loadStats]);

  useEffect(() => {
    if (!data) return;
    const timer = window.setTimeout(() => setAnimateCharts(false), 900);
    return () => window.clearTimeout(timer);
  }, [data]);

  useEffect(() => {
    let cancelled = false;
    void fetch(withBasePath(`/api/profile?date=${endDate}`))
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((json: { targetWeightKg?: number | null } | null) => {
        if (cancelled) return;
        const value = json?.targetWeightKg;
        setGoalKg(typeof value === "number" && value > 0 ? value : null);
      })
      .catch(() => {
        if (!cancelled) setGoalKg(null);
      });
    return () => {
      cancelled = true;
    };
  }, [endDate]);

  useEffect(() => {
    let cancelled = false;
    void fetch(withBasePath(`/api/streak?today=${endDate}`))
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((json: { streak?: number } | null) => {
        if (cancelled) return;
        setStreakDays(typeof json?.streak === "number" ? json.streak : null);
      })
      .catch(() => {
        if (!cancelled) setStreakDays(null);
      });
    return () => {
      cancelled = true;
    };
  }, [endDate]);

  useEffect(() => {
    setWeekShift(0);
  }, [endDate]);

  useEffect(() => {
    let cancelled = false;
    const daysBack = period === "quarter" ? 89 : period === "month" ? 29 : 6;
    const from = shiftDateKey(endDate, -daysBack);
    void (async () => {
      try {
        const resp = await fetch(
          withBasePath(`/api/workouts?from=${from}&to=${endDate}&limit=100`),
        );
        if (!resp.ok || cancelled) return;
        const payload = (await resp.json()) as {
          sessions?: Array<{
            totalLoad?: number;
            cardioDistanceKm?: number;
            elapsedSec?: number;
            endedAt?: string | null;
            setCount?: number;
            prCount?: number;
          }>;
        };
        const sessions = payload.sessions ?? [];
        if (cancelled) return;
        const summary = summarizeWorkoutPeriod(sessions);
        let cardioKm = 0;
        let prCount = 0;
        for (const s of sessions) {
          cardioKm += Number(s.cardioDistanceKm) || 0;
          prCount += Number(s.prCount) || 0;
        }
        setGymSignal({
          sessionCount: summary.count,
          tonnage: summary.tonnage,
          minutes: summary.minutes,
          cardioKm: Math.round(cardioKm * 10) / 10,
          prCount,
        });
      } catch {
        if (!cancelled) setGymSignal(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [endDate, period]);

  async function backfillTopFoodPhotos() {
    setPhotoBackfillBusy(true);
    setPhotoBackfillMsg(null);
    try {
      const resp = await fetch(withBasePath("/api/meals/images"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const payload = (await resp.json().catch(() => ({}))) as {
        error?: string;
        updated?: number;
      };
      if (!resp.ok) {
        throw new Error(payload.error ?? "Не удалось подобрать фото");
      }
      const updated = payload.updated ?? 0;
      setPhotoBackfillMsg(
        updated > 0
          ? `Обновили фото у ${updated} записей`
          : "Новых фото не нашлось — у частых блюд уже есть картинки или нет совпадений",
      );
    } catch (err) {
      setPhotoBackfillMsg(friendlyError(err, "Ошибка подбора фото"));
    } finally {
      setPhotoBackfillBusy(false);
    }
  }

  const wow = data?.weekOverWeek;

  const weekSummary =
    data && period === "week" ? buildWeekSummary(data.days, data.calorieTarget) : null;

  const proteinGap =
    data &&
    data.proteinTarget != null &&
    data.proteinTarget > 0 &&
    typeof data.avgProtein === "number"
      ? { avgProteinG: data.avgProtein, proteinTargetG: data.proteinTarget }
      : null;

  const primaryInsight =
    data && data.summary.totalMealDays > 0
      ? buildPrimaryStatsInsight({
          corridorAlert: data.corridorAlert,
          weekSummary,
          // Week rollup already covers the story — mood/WoW stay for month/90 or as fallback.
          moodInsight: period === "week" && weekSummary ? null : data.moodInsight,
          weekOverWeek: period === "week" && weekSummary ? null : wow,
          proteinGap,
          gym: gymSignal,
        })
      : null;

  const showWowSection =
    period !== "week" &&
    Boolean(wow && (wow.thisWeek.daysLogged > 0 || wow.prevWeek.daysLogged > 0)) &&
    primaryInsight?.title !== "Сравнение недель";

  return (
    <div className="stats-page-scene flex flex-col gap-4">
      {/* Sticky under the notch — scrollport is `.cv-app-main`, so top:0 sticks to its top edge */}
      <div className="sticky top-0 z-20 -mx-2.5 bg-[var(--background)] px-2.5 py-1.5 md:static md:mx-0 md:bg-transparent md:p-0">
        <div className="d3-period sm:max-w-md" role="tablist" aria-label="Период статистики">
          {([
            ["week", "7 дней"],
            ["month", "30 дней"],
            ["quarter", "90 дней"],
          ] as const).map(([p, label]) => (
            <button
              key={p}
              type="button"
              role="tab"
              aria-selected={period === p}
              className={period === p ? "is-on" : undefined}
              onClick={() => setPeriod(p)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {period === "week" ? (
        <section className="stats-chart-block" aria-label="Отчёт недели">
          <div className="mb-2 flex items-center justify-between gap-2">
            <button
              type="button"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-sm font-semibold text-[var(--accent-ink)]"
              aria-label="Прошлая неделя"
              onClick={() => setWeekShift((value) => value + 1)}
            >
              ←
            </button>
            <p className="text-sm font-semibold text-[var(--foreground)]">Отчёт недели</p>
            <button
              type="button"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-sm font-semibold text-[var(--accent-ink)] disabled:opacity-40"
              aria-label="Следующая неделя"
              disabled={weekShift === 0}
              onClick={() => setWeekShift((value) => Math.max(0, value - 1))}
            >
              →
            </button>
          </div>
          <WeeklyReportCard endDate={reportEnd} today={today} />
        </section>
      ) : null}

      <WeightForecastCard today={today} />

      {loading ? <SceneSkeleton compact label="Загрузка статистики…" /> : null}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      {data && data.summary.totalMealDays === 0 ? (
        <div className="stats-chart-block flex flex-col items-center gap-3 border-0 border-dashed py-10 text-center">
          <p className="font-display text-lg font-semibold text-[var(--foreground)]">Пока тихо</p>
          <p className="max-w-xs text-sm leading-relaxed text-[var(--muted-strong)]">
            За этот период нет записей — один приём, и здесь появится картина дня.
          </p>
          <a
            href={withBasePath("/ration")}
            className="btn btn-primary mt-1 min-h-11 px-6 text-sm"
          >
            К рациону
          </a>
          <WorkoutPeriodBlock gymSignal={gymSignal} endDate={endDate} />
        </div>
      ) : null}

      {data && data.summary.totalMealDays > 0 ? (
        <>
          {data.correlationInsight ? (
            <PrimaryInsightCard
              insight={{
                title: data.correlationInsight.title,
                body: data.correlationInsight.body,
                tone: "slate",
              }}
            />
          ) : primaryInsight ? (
            <PrimaryInsightCard insight={primaryInsight} />
          ) : null}

          <WeightProgressCard
            days={data.days}
            period={period}
            goalKg={goalKg}
            animate={animateCharts}
          />
          <ProgressTiles
            streak={streakDays}
            protein={typeof data.avgProtein === "number" ? data.avgProtein : null}
            daysInGoal={countDaysInCalorieGoal(data.days, data.calorieTarget)}
            animate={animateCharts}
          />

          {/* Month/90: keep summary tiles. Week: numbers live in insight + charts. */}
          {period !== "week" ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <StatCard
                label="Среднее ккал/день"
                value={
                  <QuietStatValue value={data.summary.avgCalories} target={data.calorieTarget} />
                }
                sub={data.calorieTarget ? "цель дня" : undefined}
                accent={!!data.calorieTarget && data.summary.avgCalories >= data.calorieTarget * 0.9 && data.summary.avgCalories <= data.calorieTarget * 1.05}
              />
              <StatCard label="Дней с едой" value={`${data.summary.totalMealDays} / ${data.days.length}`} />
              <StatCard
                label="Изменение веса"
                value={data.summary.weightChangeKg != null
                  ? `${data.summary.weightChangeKg > 0 ? "+" : ""}${data.summary.weightChangeKg} кг`
                  : "—"}
                sub={data.summary.firstWeightKg && data.summary.lastWeightKg
                  ? `${data.summary.firstWeightKg} → ${data.summary.lastWeightKg} кг`
                  : undefined}
              />
            </div>
          ) : null}

          {/* Calories — primary chart (D6: no card chrome) */}
          <section className="stats-chart-block">
            <StatsSectionHeader
              title="Калории по дням"
              meta={
                data.calorieTarget ? (
                  <span className="flex items-center gap-1.5 text-[var(--muted)]">
                    <span
                      className="inline-block h-0 w-6 border-t border-dashed"
                      style={{ borderColor: "color-mix(in srgb, var(--muted) 60%, transparent)" }}
                      aria-hidden
                    />
                    цель <QuietStatValue value={data.calorieTarget} target={data.calorieTarget} />
                  </span>
                ) : null
              }
            />
            <div className="mt-4">
              <StatsBarChart
                days={data.days}
                period={period}
                targetValue={data.calorieTarget}
                today={today}
                animate={animateCharts}
              />
            </div>
          </section>

          <WorkoutPeriodBlock gymSignal={gymSignal} endDate={endDate} />

          <button
            type="button"
            className="stats-more-toggle"
            aria-expanded={chartsOpen}
            onClick={() => setChartsOpen((v) => !v)}
          >
            <span>
              {chartsOpen
                ? "Скрыть графики"
                : period === "month"
                  ? "Ещё графики: недели, БЖУ, календарь"
                  : "Ещё графики: недели и БЖУ"}
            </span>
            <span className={`text-[var(--muted)] transition-transform ${chartsOpen ? "rotate-180" : ""}`} aria-hidden>
              ▾
            </span>
          </button>

          {chartsOpen ? (
            <>
          {showWowSection && wow ? (
            <section className="stats-chart-block">
              <StatsSectionHeader
                title="Спокойное сравнение недель"
                under="Средние ккал в дни с записями — без оценок «хорошо/плохо», просто ориентир."
              />
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-[var(--accent-soft)] px-4 py-3">
                  <p className="text-xs font-medium uppercase tracking-wide text-[var(--accent)]">Эта неделя</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--foreground)]">
                    {wow.thisWeek.daysLogged > 0 ? (
                      <QuietStatValue value={wow.thisWeek.avgCalories} target={data.calorieTarget} />
                    ) : (
                      "—"
                    )}
                  </p>
                  <p className="text-xs text-[var(--muted)]">
                    {wow.thisWeek.daysLogged > 0
                      ? `${wow.thisWeek.daysLogged} ${pluralDays(wow.thisWeek.daysLogged)} · ${formatDateShort(wow.thisWeek.start)}–${formatDateShort(wow.thisWeek.end)}`
                      : "нет записей"}
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--surface-mist)] px-4 py-3">
                  <p className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">Прошлая</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--foreground)]">
                    {wow.prevWeek.daysLogged > 0 ? (
                      <QuietStatValue value={wow.prevWeek.avgCalories} target={data.calorieTarget} />
                    ) : (
                      "—"
                    )}
                  </p>
                  <p className="text-xs text-[var(--muted)]">
                    {wow.prevWeek.daysLogged > 0
                      ? `${wow.prevWeek.daysLogged} ${pluralDays(wow.prevWeek.daysLogged)} · ${formatDateShort(wow.prevWeek.start)}–${formatDateShort(wow.prevWeek.end)}`
                      : "нет записей"}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--border-hairline)] px-4 py-3">
                  <p className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">Разница</p>
                  <p
                    className={`mt-1 text-2xl font-bold tabular-nums ${
                      wow.deltaAvgCalories == null
                        ? "text-[var(--muted)]"
                        : wow.deltaAvgCalories > 0
                          ? "text-amber-700"
                          : wow.deltaAvgCalories < 0
                            ? "text-[var(--accent)]"
                            : "text-[var(--foreground)]"
                    }`}
                  >
                    {wow.deltaAvgCalories == null
                      ? "—"
                      : hideNumbers
                        ? wow.deltaAvgCalories > 0
                          ? "больше"
                          : wow.deltaAvgCalories < 0
                            ? "меньше"
                            : "так же"
                        : `${wow.deltaAvgCalories > 0 ? "+" : ""}${wow.deltaAvgCalories}`}
                  </p>
                  <p className="text-xs text-[var(--muted)]">
                    {wow.deltaAvgCalories == null
                      ? "нужны обе недели"
                      : Math.abs(wow.deltaAvgCalories) < 40
                        ? "почти как прошлая"
                        : hideNumbers
                          ? wow.deltaAvgCalories < 0
                            ? "ниже прошлой"
                            : "выше прошлой"
                          : wow.deltaAvgCalories < 0
                            ? `ниже прошлой примерно на ${Math.abs(wow.deltaAvgCalories)} ккал`
                            : `выше прошлой примерно на ${wow.deltaAvgCalories} ккал`}
                  </p>
                </div>
              </div>
            </section>
          ) : null}

          {period === "month" ? (
            <MonthHeatmap
              days={data.days}
              calorieTarget={data.calorieTarget}
              endDate={endDate}
            />
          ) : null}

          {/* Macros */}
          <section className="stats-chart-block">
            <StatsSectionHeader
              title="БЖУ по дням"
              meta={
                data.waterTarget != null && (data.avgWaterMl ?? 0) > 0 ? (
                  <span>
                    вода ср. {formatWaterOf(data.avgWaterMl ?? 0, data.waterTarget)}
                  </span>
                ) : null
              }
              under={
                [
                  data.fiberTarget != null
                    ? `клетчатка ср. ${Math.round(data.avgFiber ?? 0)} / ${Math.round(data.fiberTarget)} г`
                    : null,
                  data.sugarTarget != null
                    ? `сахар ср. ${Math.round(data.avgSugar ?? 0)} / ${Math.round(data.sugarTarget)} г`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || null
              }
            />
            <div className="mt-4">
              <MacroChart days={data.days} period={period} />
            </div>
          </section>

            </>
          ) : null}

          <button
            type="button"
            className="stats-more-toggle"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((v) => !v)}
          >
            <span>{moreOpen ? "Скрыть детали" : "Ещё: частые блюда и время"}</span>
            <span className={`text-[var(--muted)] transition-transform ${moreOpen ? "rotate-180" : ""}`} aria-hidden>
              ▾
            </span>
          </button>

          {moreOpen ? (
            <>
          {/* Top foods */}
          {data.topFoods.length > 0 ? (
            <section className="stats-chart-block">
              <StatsSectionHeader
                title="Что вы часто едите"
                meta={
                  <button
                    type="button"
                    className="btn-quiet text-sm text-[var(--accent-ink)]"
                    disabled={photoBackfillBusy}
                    onClick={() => void backfillTopFoodPhotos()}
                  >
                    {photoBackfillBusy ? "Подбираем…" : "Подобрать фото"}
                  </button>
                }
              />
              {photoBackfillMsg ? (
                <p className="mt-1 text-xs text-[var(--muted)]">{photoBackfillMsg}</p>
              ) : null}
              <ul className="mt-3 divide-y divide-[var(--border-hairline)]">
                {data.topFoods.map((food) => (
                  <li key={food.dishName} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{decodeHtmlEntities(food.dishName)}</p>
                      <p className="text-xs text-[var(--muted)]">
                        ~<QuietStatValue value={food.avgCalories} target={data.calorieTarget} />
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent)]">
                      {food.count}×
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {/* Timing */}
          {data.hourlyCalories.some((v) => v > 0) ? (
            <section className="stats-chart-block">
              <StatsSectionHeader
                title="Когда вы едите"
                under="Калории по часам суток за период"
              />
              <div className="mt-4">
                <TimingChart hourlyCalories={data.hourlyCalories} />
              </div>
            </section>
          ) : null}

            </>
          ) : null}
        </>
      ) : null}

      <MyPathSection today={today} />

      <section id="plan-week" className="stats-chart-block" aria-label="План недели">
        <h2 className="text-lg font-bold text-[var(--foreground)]">План недели</h2>
        <div className="mt-3">
          <WeeklyPlan selectedDate={endDate} today={today} showPlanLink={false} embedded />
          <ShoppingListPanel selectedDate={endDate} embedded />
        </div>
      </section>
    </div>
  );
}
