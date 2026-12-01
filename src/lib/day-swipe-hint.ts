/** Однократная подсказка свайпа дней после третьего дня использования. */

export const DAY_SWIPE_HINT_KEY = "cv-day-swipe-hint-v1";
export const DAY_SWIPE_HINT_AFTER_DAYS = 3;

export type DaySwipeHintState = {
  days: string[];
  seen: boolean;
};

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function emptyDaySwipeHint(): DaySwipeHintState {
  return { days: [], seen: false };
}

export function parseDaySwipeHint(raw: unknown): DaySwipeHintState {
  if (!raw || typeof raw !== "object") return emptyDaySwipeHint();
  const row = raw as { days?: unknown; seen?: unknown };
  const days = Array.isArray(row.days)
    ? row.days.filter((day): day is string => typeof day === "string" && DATE_KEY.test(day))
    : [];
  return { days: [...new Set(days)].slice(-30), seen: row.seen === true };
}

export function withUsageDay(state: DaySwipeHintState, dateKey: string): DaySwipeHintState {
  if (!DATE_KEY.test(dateKey) || state.days.includes(dateKey)) return state;
  return { ...state, days: [...state.days, dateKey].slice(-30) };
}

export function shouldShowDaySwipeHint(state: DaySwipeHintState): boolean {
  return !state.seen && state.days.length >= DAY_SWIPE_HINT_AFTER_DAYS;
}
