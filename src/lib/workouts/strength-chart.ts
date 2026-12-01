/**
 * Линия расчётного максимума и объёма за 8–12 недель.
 * В ряд входят только подходы с completed === true. Кардио без веса не рисуется.
 */

import { shiftDateKeyUtc, weekStartMonday } from "@/lib/streak-utils";
import { estimated1Rm } from "@/lib/workouts/prs";

export const STRENGTH_CHART_WEEKS = 12;

export type StrengthChartSet = {
  weightKg?: number | null;
  reps?: number | null;
  completed?: boolean | null;
  setType?: string | null;
};

export type StrengthChartSession = {
  date: string;
  kind?: string | null;
  sets: readonly StrengthChartSet[];
};

export type StrengthWeekPoint = {
  weekStart: string;
  e1rm: number | null;
  volume: number | null;
  pr: boolean;
};

export type StrengthChart = {
  show: boolean;
  weeks: StrengthWeekPoint[];
};

function clampWeeks(weeks: number | undefined): number {
  if (weeks == null) return STRENGTH_CHART_WEEKS;
  return Math.min(12, Math.max(8, Math.round(weeks)));
}

function counts(set: StrengthChartSet): boolean {
  return set.completed === true && (set.setType ?? "working") !== "warmup";
}

export function sessionStrengthPoint(session: StrengthChartSession): { e1rm: number; volume: number } | null {
  if (session.kind === "cardio" || session.kind === "duration" || session.kind === "bodyweight") return null;
  let e1rm = 0;
  let volume = 0;
  for (const set of session.sets) {
    if (!counts(set)) continue;
    const weight = Number(set.weightKg);
    const reps = Number(set.reps);
    if (!Number.isFinite(weight) || weight <= 0 || !Number.isFinite(reps) || reps <= 0) continue;
    volume += weight * reps;
    e1rm = Math.max(e1rm, estimated1Rm(weight, reps));
  }
  if (!(e1rm > 0)) return null;
  return { e1rm, volume: Math.round(volume * 10) / 10 };
}

export function buildStrengthChartFromPoints(input: {
  points: readonly { date: string; e1rm: number; volume: number }[];
  today: string;
  timezone?: string | null;
  weeks?: number;
}): StrengthChart {
  const weekCount = clampWeeks(input.weeks);
  const endWeek = weekStartMonday(input.today, input.timezone);
  const starts: string[] = [];
  for (let index = weekCount - 1; index >= 0; index -= 1) {
    starts.push(shiftDateKeyUtc(endWeek, -7 * index));
  }
  const buckets = new Map<string, { e1rm: number; volume: number }>();
  let anyWeight = false;
  for (const point of input.points) {
    if (!(point.e1rm > 0)) continue;
    anyWeight = true;
    const week = weekStartMonday(point.date, input.timezone);
    const bucket = buckets.get(week) ?? { e1rm: 0, volume: 0 };
    bucket.e1rm = Math.max(bucket.e1rm, point.e1rm);
    bucket.volume += point.volume;
    buckets.set(week, bucket);
  }
  if (!anyWeight) return { show: false, weeks: [] };

  let best = 0;
  const earlier = [...buckets.keys()].filter((week) => week < starts[0]!).sort();
  for (const week of earlier) best = Math.max(best, buckets.get(week)?.e1rm ?? 0);

  const weeks = starts.map((weekStart) => {
    const bucket = buckets.get(weekStart);
    if (!bucket || !(bucket.e1rm > 0)) {
      return { weekStart, e1rm: null, volume: null, pr: false };
    }
    const pr = bucket.e1rm > best;
    best = Math.max(best, bucket.e1rm);
    return {
      weekStart,
      e1rm: bucket.e1rm,
      volume: Math.round(bucket.volume * 10) / 10,
      pr,
    };
  });
  const plotted = weeks.filter((week) => week.e1rm != null);
  if (plotted.length === 0) return { show: false, weeks: [] };
  return { show: true, weeks };
}

export function buildStrengthChart(input: {
  sessions: readonly StrengthChartSession[];
  today: string;
  timezone?: string | null;
  weeks?: number;
}): StrengthChart {
  const points = [];
  for (const session of input.sessions) {
    const point = sessionStrengthPoint(session);
    if (!point) continue;
    points.push({ date: session.date, e1rm: point.e1rm, volume: point.volume });
  }
  return buildStrengthChartFromPoints({
    points,
    today: input.today,
    timezone: input.timezone,
    weeks: input.weeks,
  });
}
