/**
 * Одно правило «дня серии»: любая запись еды или засчитанная тренировка.
 * Листок, квесты и вода-привычка живут своими порогами — здесь их не смешиваем.
 * Новые дни только добавляются: серия не становится короче, чем по одним приёмам.
 */

import { sessionCountsAsGym } from "@/lib/leaf-chest";
import {
  computeLongestStreak,
  computeStreakFromSet,
  shiftDateKeyUtc,
  weekStartMonday,
} from "@/lib/streak-utils";

export type StreakGymSet = {
  setType?: string | null;
  completed?: boolean | null;
  reps?: number | null;
  durationSec?: number | null;
  distanceKm?: number | null;
};

export type StreakGymSession = {
  date: string;
  endedAt: Date | null;
  startedAt: Date | null;
  exercises: Array<{ sets: StreakGymSet[] }>;
};

/** День засчитан для серии. Заморозка сюда не входит — она закрывает пропуск отдельно. */
export function dayCountsForStreak(input: { hasMeal: boolean; gymCounted: boolean }): boolean {
  return input.hasMeal || input.gymCounted;
}

/** Даты тренировок, которые продлевают серию. Ключ даты не сдвигается часовым поясом. */
export function gymDatesForStreak(sessions: readonly StreakGymSession[], now: Date): string[] {
  const dates: string[] = [];
  for (const session of sessions) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(session.date)) continue;
    const sets = session.exercises.flatMap((exercise) => exercise.sets);
    if (
      sessionCountsAsGym(
        { endedAt: session.endedAt, startedAt: session.startedAt, sets },
        now,
      )
    ) {
      dates.push(session.date);
    }
  }
  return [...new Set(dates)];
}

export type ActiveStreakSummary = {
  /** Серия по еде, залу и заморозкам. */
  streak: number;
  /** Серия по старым правилам: только еда и заморозки. */
  mealOnlyStreak: number;
  loggedToday: boolean;
  mealLoggedToday: boolean;
  gymLoggedToday: boolean;
  streakBeforeToday: number;
  longestStreak: number;
  activeDates: string[];
  mealDates: string[];
  gymDates: string[];
};

function uniqueSorted(dates: readonly string[]): string[] {
  return [...new Set(dates.filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date)))];
}

function streakEnding(dateSet: Set<string>, today: string): { streak: number; loggedToday: boolean; before: number } {
  const loggedToday = dateSet.has(today);
  const yesterday = shiftDateKeyUtc(today, -1);
  const before = computeStreakFromSet(dateSet, yesterday);
  const streak = loggedToday ? computeStreakFromSet(dateSet, today) : before;
  return { streak, loggedToday, before };
}

/** Пауза прозрачна: день не прибавляет серию и не обрывает её. */
function countSkipping(dateSet: Set<string>, pauseSet: Set<string>, from: string): number {
  let streak = 0;
  let cursor = from;
  for (let guard = 0; guard < 4000; guard += 1) {
    if (pauseSet.has(cursor)) {
      cursor = shiftDateKeyUtc(cursor, -1);
      continue;
    }
    if (dateSet.has(cursor)) {
      streak += 1;
      cursor = shiftDateKeyUtc(cursor, -1);
      continue;
    }
    break;
  }
  return streak;
}

function streakEndingSkip(
  dateSet: Set<string>,
  pauseSet: Set<string>,
  today: string,
): { streak: number; loggedToday: boolean; before: number } {
  const loggedToday = dateSet.has(today);
  const yesterday = shiftDateKeyUtc(today, -1);
  const before = countSkipping(dateSet, pauseSet, yesterday);
  const streak = loggedToday ? countSkipping(dateSet, pauseSet, today) : before;
  return { streak, loggedToday, before };
}

function gapCoveredByPause(prev: string, curr: string, pauseSet: Set<string>): boolean {
  let cursor = shiftDateKeyUtc(prev, 1);
  for (let guard = 0; guard < 400; guard += 1) {
    if (cursor >= curr) return cursor === curr;
    if (!pauseSet.has(cursor)) return false;
    cursor = shiftDateKeyUtc(cursor, 1);
  }
  return false;
}

function longestSkipping(dates: string[], pauseSet: Set<string>): number {
  const sorted = [...new Set(dates)].sort();
  if (sorted.length === 0) return 0;
  let longest = 1;
  let current = 1;
  for (let index = 1; index < sorted.length; index += 1) {
    const prev = sorted[index - 1]!;
    const curr = sorted[index]!;
    if (shiftDateKeyUtc(prev, 1) === curr || gapCoveredByPause(prev, curr, pauseSet)) {
      current += 1;
      longest = Math.max(longest, current);
    } else {
      current = 1;
    }
  }
  return longest;
}

/**
 * Сводка серии. `streak` всегда не короче `mealOnlyStreak`:
 * зал только добавляет дни, старые приёмы не выбрасываются.
 */
export function summarizeActiveStreak(input: {
  mealDates: readonly string[];
  gymDates: readonly string[];
  frozenDates: readonly string[];
  today: string;
  /** Дни паузы вырезаны из ленты. Пустой список считает серию по-старому. */
  pauseDates?: readonly string[];
}): ActiveStreakSummary {
  const pauseList = uniqueSorted(input.pauseDates ?? []);
  const pauseSet = new Set(pauseList);
  const mealDates = uniqueSorted(input.mealDates).filter((date) => !pauseSet.has(date));
  const gymDates = uniqueSorted(input.gymDates).filter((date) => !pauseSet.has(date));
  const frozenDates = uniqueSorted(input.frozenDates).filter((date) => !pauseSet.has(date));
  const mealOnly = new Set([...mealDates, ...frozenDates]);
  const active = new Set([...mealDates, ...gymDates, ...frozenDates]);
  const meal = pauseSet.size ? streakEndingSkip(mealOnly, pauseSet, input.today) : streakEnding(mealOnly, input.today);
  const next = pauseSet.size ? streakEndingSkip(active, pauseSet, input.today) : streakEnding(active, input.today);
  const streak = Math.max(next.streak, meal.streak);
  return {
    streak,
    mealOnlyStreak: meal.streak,
    loggedToday: next.loggedToday || meal.loggedToday,
    mealLoggedToday: mealDates.includes(input.today),
    gymLoggedToday: gymDates.includes(input.today),
    streakBeforeToday: Math.max(next.before, meal.before),
    longestStreak: pauseSet.size
      ? Math.max(longestSkipping([...active], pauseSet), streak)
      : Math.max(computeLongestStreak([...active]), streak),
    activeDates: [...active].sort(),
    mealDates,
    gymDates,
  };
}

/** Неделя серии считается в часовом поясе человека, сами даты дней не переписываются. */
export function activeWeekStart(today: string, timezone?: string | null): string {
  return weekStartMonday(today, timezone);
}
