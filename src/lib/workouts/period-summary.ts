/** Сводка тренировок за уже выбранный период еды и веса. */

export type PeriodSession = {
  totalLoad?: number | null;
  elapsedSec?: number | null;
};

export type WorkoutPeriodSummary = {
  count: number;
  tonnage: number;
  minutes: number;
};

export function summarizeWorkoutPeriod(sessions: readonly PeriodSession[]): WorkoutPeriodSummary {
  let tonnage = 0;
  let seconds = 0;
  for (const session of sessions) {
    tonnage += Number(session.totalLoad) || 0;
    seconds += Math.max(0, Number(session.elapsedSec) || 0);
  }
  return {
    count: sessions.length,
    tonnage: Math.round(tonnage),
    minutes: Math.round(seconds / 60),
  };
}

export function formatWorkoutMinutes(minutes: number): string {
  if (!(minutes > 0)) return "—";
  if (minutes < 60) return `${minutes} мин`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} ч ${rest} мин` : `${hours} ч`;
}
