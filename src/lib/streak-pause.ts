/**
 * Пауза серии: отпуск или болезнь на 1–7 дней.
 * Дни вырезаются из ленты: серию не рвут и не удлиняют.
 * Это не недельный щит заморозки.
 */

import { shiftDateKeyUtc } from "@/lib/streak-utils";

export const PAUSE_REASONS = ["vacation", "sick"] as const;
export type PauseReason = (typeof PAUSE_REASONS)[number];

export type StreakPause = {
  start: string;
  end: string;
  reason: PauseReason;
  createdAt: string;
};

export type StreakPauseView = {
  start: string;
  end: string;
  reason: PauseReason;
  reasonLabel: string;
  active: boolean;
  upcoming: boolean;
  label: string;
};

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function isPauseDateKey(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_KEY.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  return parsed.toISOString().slice(0, 10) === value;
}

export function pauseReasonLabel(reason: PauseReason): string {
  return reason === "sick" ? "Болею" : "Отпуск";
}

/** «12 декабря» — без года и без давления. */
export function formatDayMonth(dateKey: string): string {
  if (!isPauseDateKey(dateKey)) return dateKey;
  const [year, month, day] = dateKey.split("-").map(Number);
  const formatted = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day, 12)));
  return formatted.replace(/\s*г\.?\s*$/u, "");
}

export function pauseStatusCopy(end: string, streak: number): string {
  return `Пауза до ${formatDayMonth(end)} · серия на паузе: ${streak}`;
}

/** Включительно. 2024-02-27 … 2024-03-04 — 7 дней, с 29 февраля. */
export function inclusivePauseDays(start: string, end: string): number | null {
  if (!isPauseDateKey(start) || !isPauseDateKey(end)) return null;
  const from = Date.parse(`${start}T12:00:00Z`);
  const to = Date.parse(`${end}T12:00:00Z`);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
  return Math.round((to - from) / 86_400_000) + 1;
}

export function pauseRangesOverlap(
  left: { start: string; end: string },
  right: { start: string; end: string },
): boolean {
  return left.start <= right.end && right.start <= left.end;
}

export function readStreakPauses(json: unknown): StreakPause[] {
  if (!json || typeof json !== "object" || Array.isArray(json)) return [];
  const raw = (json as { streakPauses?: unknown }).streakPauses;
  if (!Array.isArray(raw)) return [];
  const pauses: StreakPause[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const row = item as { start?: unknown; end?: unknown; reason?: unknown; createdAt?: unknown };
    if (!isPauseDateKey(row.start) || !isPauseDateKey(row.end)) continue;
    if (row.end < row.start) continue;
    if (row.reason !== "vacation" && row.reason !== "sick") continue;
    const createdAt = typeof row.createdAt === "string" && row.createdAt ? row.createdAt : row.start;
    pauses.push({ start: row.start, end: row.end, reason: row.reason, createdAt });
  }
  return pauses;
}

export function expandPauseDates(pauses: readonly StreakPause[]): string[] {
  const dates: string[] = [];
  for (const pause of pauses) {
    let cursor = pause.start;
    for (let guard = 0; guard < 8; guard += 1) {
      dates.push(cursor);
      if (cursor === pause.end) break;
      cursor = shiftDateKeyUtc(cursor, 1);
    }
  }
  return [...new Set(dates)];
}

export function dateInPause(dateKey: string, pauses: readonly StreakPause[]): boolean {
  return pauses.some((pause) => pause.start <= dateKey && dateKey <= pause.end);
}

/** Уже было начало паузы в этом календарном месяце дат пользователя. */
export function pauseMonthBlocked(existing: readonly StreakPause[], start: string): boolean {
  const month = start.slice(0, 7);
  return existing.some((pause) => pause.start.slice(0, 7) === month);
}

export function planStreakPause(input: {
  existing: readonly StreakPause[];
  start: string;
  end: string;
  reason: unknown;
  today: string;
  createdAt: string;
}): { ok: true; pause: StreakPause } | { ok: false; error: string } {
  if (!isPauseDateKey(input.today)) return { ok: false, error: "Не понял сегодняшний день" };
  if (!isPauseDateKey(input.start) || !isPauseDateKey(input.end)) {
    return { ok: false, error: "Даты паузы — в формате ГГГГ-ММ-ДД" };
  }
  if (input.reason !== "vacation" && input.reason !== "sick") {
    return { ok: false, error: "Укажите причину: отпуск или болезнь" };
  }
  if (input.start < input.today) {
    return { ok: false, error: "Нельзя начать паузу задним числом" };
  }
  if (input.end < input.start) {
    return { ok: false, error: "Конец паузы раньше начала" };
  }
  const days = inclusivePauseDays(input.start, input.end);
  if (days == null || days < 1 || days > 7) {
    return { ok: false, error: "Пауза от 1 до 7 дней" };
  }
  if (pauseMonthBlocked(input.existing, input.start)) {
    return { ok: false, error: "В этом месяце пауза уже была" };
  }
  const next = { start: input.start, end: input.end };
  if (input.existing.some((pause) => pauseRangesOverlap(pause, next))) {
    return { ok: false, error: "Пауза пересекается с другой" };
  }
  return {
    ok: true,
    pause: {
      start: input.start,
      end: input.end,
      reason: input.reason,
      createdAt: input.createdAt,
    },
  };
}

/**
 * Завершить сегодняшнюю паузу или отменить ещё не начатую.
 * Прошедшие дни начатой паузы не переписываются.
 */
export function finishStreakPause(
  existing: readonly StreakPause[],
  today: string,
): { ok: true; pauses: StreakPause[] } | { ok: false; error: string } {
  if (!isPauseDateKey(today)) return { ok: false, error: "Не понял сегодняшний день" };
  const activeIndex = existing.findIndex((pause) => pause.start <= today && today <= pause.end);
  if (activeIndex >= 0) {
    const pause = existing[activeIndex]!;
    if (pause.end === today) return { ok: true, pauses: [...existing] };
    const next = existing.slice();
    next[activeIndex] = { ...pause, end: today };
    return { ok: true, pauses: next };
  }
  const futureIndex = existing.findIndex((pause) => pause.start > today);
  if (futureIndex >= 0) {
    return { ok: true, pauses: existing.filter((_, index) => index !== futureIndex) };
  }
  return { ok: false, error: "Сейчас нет паузы" };
}

export function pauseView(
  pauses: readonly StreakPause[],
  today: string,
  streak: number,
): StreakPauseView | null {
  const active = pauses.find((pause) => pause.start <= today && today <= pause.end);
  if (active) {
    return {
      start: active.start,
      end: active.end,
      reason: active.reason,
      reasonLabel: pauseReasonLabel(active.reason),
      active: true,
      upcoming: false,
      label: pauseStatusCopy(active.end, streak),
    };
  }
  const upcoming = pauses
    .filter((pause) => pause.start > today)
    .sort((left, right) => (left.start < right.start ? -1 : 1))[0];
  if (!upcoming) return null;
  return {
    start: upcoming.start,
    end: upcoming.end,
    reason: upcoming.reason,
    reasonLabel: pauseReasonLabel(upcoming.reason),
    active: false,
    upcoming: true,
    label: `Пауза с ${formatDayMonth(upcoming.start)} до ${formatDayMonth(upcoming.end)}`,
  };
}
