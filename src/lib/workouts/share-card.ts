/**
 * Данные картинки итога тренировки.
 * Имя, почта и другие личные поля сюда не входят.
 */

import { formatDistanceKm, formatDurationMinutes } from "@/lib/workouts/cardio";
import { formatWorkoutLoad } from "@/lib/workouts/format";
import { formatPrSummary, type ExercisePrs } from "@/lib/workouts/prs";
import { formatSessionClock } from "@/lib/workouts/session-clock";

export type WorkoutShareRecord = {
  name: string;
  prs: ExercisePrs;
};

export type WorkoutShareCard = {
  date: string;
  elapsedLabel: string;
  loadLabel: string;
  setsLabel: string;
  records: string[];
};

function setsLabel(completed: number, total: number): string {
  const done = Math.max(0, Math.round(completed));
  const all = Math.max(done, Math.round(total));
  if (all > done) return `${done} из ${all}`;
  const n = all % 100;
  const word = n % 10 === 1 && n !== 11 ? "подход" : n % 10 >= 2 && n % 10 <= 4 && (n < 12 || n > 14) ? "подхода" : "подходов";
  return `${all} ${word}`;
}

export function shareRecordLines(records: readonly WorkoutShareRecord[]): string[] {
  const lines: string[] = [];
  for (const record of records) {
    const summary = formatPrSummary(record.prs);
    const name = record.name.trim();
    if (!summary || !name) continue;
    lines.push(`${name}: ${summary}`);
  }
  return lines;
}

export function buildWorkoutShareCard(input: {
  date: string;
  elapsedSec: number;
  totalLoad: number;
  completedSets: number;
  totalSets: number;
  cardioOnly?: boolean;
  cardioDistanceKm?: number;
  cardioDurationSec?: number;
  records?: readonly WorkoutShareRecord[];
  recordLines?: readonly string[];
}): WorkoutShareCard {
  const loadLabel = input.cardioOnly
    ? [
        (input.cardioDistanceKm ?? 0) > 0 ? `${formatDistanceKm(input.cardioDistanceKm ?? 0)} км` : null,
        (input.cardioDurationSec ?? 0) > 0 ? formatDurationMinutes(input.cardioDurationSec ?? 0) : null,
      ]
        .filter(Boolean)
        .join(" · ") || "кардио"
    : `${formatWorkoutLoad(input.totalLoad)} кг`;
  const fromPrs = shareRecordLines(input.records ?? []);
  const extra = (input.recordLines ?? []).map((line) => line.trim()).filter(Boolean);
  return {
    date: input.date,
    elapsedLabel: formatSessionClock(input.elapsedSec),
    loadLabel,
    setsLabel: setsLabel(input.completedSets, input.totalSets),
    records: [...fromPrs, ...extra],
  };
}
