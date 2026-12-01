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

/**
 * Сводка серии. `streak` всегда не короче `mealOnlyStreak`:
 * зал только добавляет дни, старые приёмы не выбрасываются.
 */
export function summarizeActiveStreak(input: {
  mealDates: readonly string[];
  gymDates: readonly string[];
  frozenDates: readonly string[];
  today: string;
}): ActiveStreakSummary {
  const mealDates = uniqueSorted(input.mealDates);
  const gymDates = uniqueSorted(input.gymDates);
  const frozenDates = uniqueSorted(input.frozenDates);
  const mealOnly = new Set([...mealDates, ...frozenDates]);
  const active = new Set([...mealDates, ...gymDates, ...frozenDates]);
  const meal = streakEnding(mealOnly, input.today);
  const next = streakEnding(active, input.today);
  const streak = Math.max(next.streak, meal.streak);
  return {
    streak,
    mealOnlyStreak: meal.streak,
    loggedToday: next.loggedToday || meal.loggedToday,
    mealLoggedToday: mealDates.includes(input.today),
    gymLoggedToday: gymDates.includes(input.today),
    streakBeforeToday: Math.max(next.before, meal.before),
    longestStreak: Math.max(computeLongestStreak([...active]), streak),
    activeDates: [...active].sort(),
    mealDates,
    gymDates,
  };
}

/** Неделя серии считается в часовом поясе человека, сами даты дней не переписываются. */
export function activeWeekStart(today: string, timezone?: string | null): string {
  return weekStartMonday(today, timezone);
}
