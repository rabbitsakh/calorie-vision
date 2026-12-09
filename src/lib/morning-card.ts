/** Утренняя карточка на «Сегодня»: с 05:00 до 11:00, пока есть что сделать. */

export const MORNING_CARD_FROM_HOUR = 5;
export const MORNING_CARD_UNTIL_HOUR = 11;
export const MORNING_DISMISS_KEY = "cv-morning-dismiss-v1";
export const MORNING_DONE_KEY = "cv-morning-done-v1";

export type MorningDone = {
  date: string;
  water: boolean;
  workout: boolean;
};

export function morningCardState(input: {
  hour: number;
  dismissed: boolean;
  urgent: boolean;
  weightLogged: boolean;
  waterDone: boolean;
  workoutPlanned: boolean;
  workoutDone: boolean;
}): { show: boolean; weight: boolean; water: boolean; workout: boolean } {
  const weight = !input.weightLogged;
  const water = !input.waterDone;
  const workout = input.workoutPlanned && !input.workoutDone;
  const hour = Number.isFinite(input.hour) ? input.hour : 12;
  const show =
    hour >= MORNING_CARD_FROM_HOUR &&
    hour < MORNING_CARD_UNTIL_HOUR &&
    !input.dismissed &&
    !input.urgent &&
    (weight || water || workout);
  return { show, weight: show && weight, water: show && water, workout: show && workout };
}

export function parseMorningDone(raw: unknown, today: string): MorningDone {
  if (!raw || typeof raw !== "object") return { date: today, water: false, workout: false };
  const row = raw as { date?: unknown; water?: unknown; workout?: unknown };
  if (row.date !== today) return { date: today, water: false, workout: false };
  return { date: today, water: row.water === true, workout: row.workout === true };
}
