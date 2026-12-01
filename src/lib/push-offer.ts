/**
 * Предложение напоминаний после первой записи: 1–2 вида, по умолчанию обед и «Закрыть день».
 * Системное разрешение запрашивает только кнопка «Включить».
 */

import {
  REMINDER_SCHEDULE,
  type PushReminderPrefs,
} from "@/lib/push-reminder-schedule";

export type PushOfferKind = "lunch" | "close_day";

export const PUSH_OFFER_DEFAULTS: readonly PushOfferKind[] = ["lunch", "close_day"];

export const PUSH_OFFER_LINES = [
  "Обед — около 13:00, если приём ещё не записан",
  "Закрыть день — в 20:00: итог, настроение и серия одним сообщением",
] as const;

export function shouldOfferPushReminders(input: {
  hasSavedMeal: boolean;
  dismissed: boolean;
}): boolean {
  return input.hasSavedMeal && !input.dismissed;
}

/** Не больше двух и не ноль: третий вид не добавляется, последний не снимается. */
export function togglePushOffer(
  selected: readonly PushOfferKind[],
  kind: PushOfferKind,
): PushOfferKind[] {
  const current = selected.filter((item, index) => selected.indexOf(item) === index);
  if (current.includes(kind)) {
    if (current.length <= 1) return [...current];
    return current.filter((item) => item !== kind);
  }
  if (current.length >= 2) return [...current];
  return [...current, kind];
}

/** Включает только выбранное. «Закрыть день» — это чек-ин, вечерние виды сольются в него. */
export function prefsFromPushOffer(selected: readonly PushOfferKind[]): PushReminderPrefs {
  const prefs: PushReminderPrefs = {};
  for (const slot of REMINDER_SCHEDULE) {
    prefs[slot.kind] = { enabled: false };
  }
  if (selected.includes("lunch")) prefs.lunch = { enabled: true };
  if (selected.includes("close_day")) prefs.checkin = { enabled: true };
  return prefs;
}
