"use client";

import { formatDateShort } from "@/lib/dates";
import { chartAriaLabel } from "@/lib/chart-a11y";
import {
  buildStrengthChart,
  buildStrengthChartFromPoints,
  type StrengthChartSession,
  type StrengthWeekPoint,
} from "@/lib/workouts/strength-chart";

function pathFor(points: Array<{ index: number; value: number }>, xOf: (index: number) => number, yOf: (value: number) => number): string {
  let path = "";
  let pen = false;
  for (const point of points) {
    const command = pen ? "L" : "M";
    path += `${command}${xOf(point.index).toFixed(1)} ${yOf(point.value).toFixed(1)} `;
    pen = true;
  }
  return path.trim();
}

export function StrengthWeekChart({
  sessions = [],
  points,
  today,
}: {
  sessions?: readonly StrengthChartSession[];
  points?: readonly { date: string; e1rm: number; volume: number }[];
  today: string;
}) {
  const chart = points
    ? buildStrengthChartFromPoints({ points, today })
    : buildStrengthChart({ sessions, today });
  if (!chart.show) return null;
  const e1 = chart.weeks
    .map((week, index) => (week.e1rm != null ? { index, value: week.e1rm, week } : null))
    .filter((point): point is { index: number; value: number; week: StrengthWeekPoint } => point != null);
  const volume = chart.weeks
    .map((week, index) => (week.volume != null ? { index, value: week.volume } : null))
    .filter((point): point is { index: number; value: number } => point != null);
  const w = 320;
  const h = 168;
  const left = 36;
  const right = 8;
  const top = 12;
  const bottom = 28;
  const xOf = (index: number) =>
    left + (chart.weeks.length <= 1 ? 0 : (index / (chart.weeks.length - 1)) * (w - left - right));
  const seriesPath = (points: Array<{ index: number; value: number }>) => {
    const values = points.map((point) => point.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const pad = Math.max(1, (max - min) * 0.15);
    const yMin = Math.max(0, min - pad);
    const yMax = max + pad;
    const span = yMax - yMin || 1;
    const yOf = (value: number) => top + (1 - (value - yMin) / span) * (h - top - bottom);
    return pathFor(points, xOf, yOf);
  };
  const e1Path = seriesPath(e1);
  const volumePath = seriesPath(volume);
  const yOfE1 = (() => {
    const values = e1.map((point) => point.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const pad = Math.max(1, (max - min) * 0.15);
    const yMin = Math.max(0, min - pad);
    const yMax = max + pad;
    const span = yMax - yMin || 1;
    return (value: number) => top + (1 - (value - yMin) / span) * (h - top - bottom);
  })();
  const label = chartAriaLabel(
    "Сила за недели",
    e1.map((point) => ({
      label: formatDateShort(point.week.weekStart),
      value: `${point.value} кг${point.week.pr ? ", рекорд" : ""}`,
    })),
  );
  const first = chart.weeks[0]?.weekStart;
  const last = chart.weeks[chart.weeks.length - 1]?.weekStart;
  return (
    <div data-testid="strength-chart">
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">8–12 недель</p>
      <svg viewBox={`0 0 ${w} ${h}`} className="gym-axis-chart" role="img" aria-label={label}>
        <path d={volumePath} fill="none" stroke="var(--chart-weight)" strokeWidth="2" />
        <path d={e1Path} fill="none" stroke="var(--chart-line)" strokeWidth="2.5" />
        {e1.map((point) => (
          <circle
            key={point.week.weekStart}
            cx={xOf(point.index)}
            cy={yOfE1(point.value)}
            r={point.week.pr ? 5 : 3}
            fill={point.week.pr ? "var(--chart-marker)" : "var(--chart-line)"}
            stroke="var(--chart-marker-ink)"
            strokeWidth={point.week.pr ? 1 : 0}
          />
        ))}
        {first ? (
          <text x={xOf(0)} y={h - 6} className="gym-axis-chart__label">
            {formatDateShort(first)}
          </text>
        ) : null}
        {last ? (
          <text x={w - 70} y={h - 6} className="gym-axis-chart__label">
            {formatDateShort(last)}
          </text>
        ) : null}
      </svg>
      <p className="mt-1 text-xs text-[var(--muted)]">Линия — расчётный максимум, тонкая — объём. Крупная точка — рекорд.</p>
    </div>
  );
}
