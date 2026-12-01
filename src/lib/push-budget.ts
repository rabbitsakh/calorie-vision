/**
 * Дневной бюджет пушей и одно вечернее «Закрыть день».
 * Вечерние виды не шлются по своим часам: они складываются в одно сообщение.
 */

import {
  effectiveReminderSchedule,
  isEmptyPushReminderPrefs,
  quietFirstRunPrefs,
  type PushReminderPrefs,
  type ReminderKind,
} from "@/lib/push-reminder-schedule";

export const DAILY_PUSH_BUDGET = 3;

export const CLOSE_DAY_KIND = "close_day" as const;
export type CloseDayKind = typeof CLOSE_DAY_KIND;

export const CLOSE_DAY_DEFAULT_HOUR = 20;

/** Виды, которые вечером сливаются в одно «Закрыть день». */
export const CLOSE_DAY_KINDS = [
  "dinner",
  "water_evening",
  "calories",
  "evening_summary",
  "streak",
  "checkin",
] as const satisfies readonly ReminderKind[];

const CLOSE_DAY_SET = new Set<string>(CLOSE_DAY_KINDS);

/** Больше — важнее. Серия и чек-ин выше сводки калорий. */
const PRIORITY: Record<string, number> = {
  close_day: 100,
  streak: 96,
  checkin: 94,
  unlogged_dinner: 80,
  lunch: 70,
  breakfast: 65,
  dinner: 60,
  water_evening: 50,
  water_midday: 48,
  gym: 40,
  calories: 30,
  evening_summary: 28,
  weekly: 20,
  reactivation: 10,
};

export function reminderPriority(kind: string): number {
  return PRIORITY[kind] ?? 0;
}

export function isCloseDayKind(kind: string): kind is (typeof CLOSE_DAY_KINDS)[number] {
  return CLOSE_DAY_SET.has(kind);
}

function resolvedPrefs(prefs?: PushReminderPrefs | null): PushReminderPrefs {
  return isEmptyPushReminderPrefs(prefs) ? quietFirstRunPrefs() : prefs!;
}

function kindEnabled(prefs: PushReminderPrefs, kind: ReminderKind): boolean {
  const pref = prefs[kind];
  if (kind === "unlogged_dinner" || kind === "evening_summary") return pref?.enabled === true;
  return pref?.enabled !== false;
}

/** Час «Закрыть день»: явный час чек-ина, иначе самый поздний явный час, иначе 20:00. */
export function closeDayHour(prefs?: PushReminderPrefs | null): number {
  const resolved = resolvedPrefs(prefs);
  if (kindEnabled(resolved, "checkin") && resolved.checkin?.hour != null) {
    return clampHour(resolved.checkin.hour);
  }
  let latest: number | null = null;
  for (const kind of CLOSE_DAY_KINDS) {
    if (!kindEnabled(resolved, kind)) continue;
    const hour = resolved[kind]?.hour;
    if (hour == null) continue;
    const next = clampHour(hour);
    if (latest == null || next > latest) latest = next;
  }
  return latest ?? CLOSE_DAY_DEFAULT_HOUR;
}

function clampHour(hour: number): number {
  return Math.min(23, Math.max(0, Math.trunc(hour)));
}

export type PlannedReminder = {
  kind: ReminderKind | CloseDayKind;
  hour: number;
  weekday?: number;
  /** Вечерние виды, которые вошли в «Закрыть день». */
  sources?: ReminderKind[];
};

export function collapseReminderSchedule(
  prefs?: PushReminderPrefs | null,
): PlannedReminder[] {
  const slots = effectiveReminderSchedule(prefs);
  const sources = slots.filter((slot) => isCloseDayKind(slot.kind));
  const rest: PlannedReminder[] = slots
    .filter((slot) => !isCloseDayKind(slot.kind))
    .map((slot) => ({
      kind: slot.kind,
      hour: slot.hour,
      ...(slot.weekday != null ? { weekday: slot.weekday } : {}),
    }));
  if (sources.length === 0) return rest;
  rest.push({
    kind: CLOSE_DAY_KIND,
    hour: closeDayHour(prefs),
    sources: sources.map((slot) => slot.kind),
  });
  return rest;
}

export function budgetRemaining(sentCount: number, budget = DAILY_PUSH_BUDGET): number {
  if (!Number.isFinite(sentCount) || sentCount <= 0) return budget;
  return Math.max(0, budget - Math.floor(sentCount));
}

/** Все виды на этот час, по приоритету. Бюджет применяет вызывающий, пропуская пустые тексты. */
export function rankDueReminders(
  hour: number,
  weekday: number,
  prefs?: PushReminderPrefs | null,
): PlannedReminder[] {
  return collapseReminderSchedule(prefs)
    .filter((slot) => {
      if (slot.hour !== hour) return false;
      if (slot.weekday != null && slot.weekday !== weekday) return false;
      return true;
    })
    .sort((a, b) => reminderPriority(b.kind) - reminderPriority(a.kind));
}

/** Не больше `budget` слотов на сутки. Недельный слот занимает место, но срабатывает только в свой день. */
export function capDailyReminders<T extends { kind: string }>(
  items: T[],
  budget = DAILY_PUSH_BUDGET,
): T[] {
  return [...items]
    .sort((a, b) => reminderPriority(b.kind) - reminderPriority(a.kind))
    .slice(0, Math.max(0, budget));
}

export function pickCloseDaySource<T>(
  sources: readonly ReminderKind[],
  build: (kind: ReminderKind) => T | null,
): { kind: ReminderKind; payload: T } | null {
  const ranked = [...sources].sort((a, b) => reminderPriority(b) - reminderPriority(a));
  for (const kind of ranked) {
    const payload = build(kind);
    if (payload) return { kind, payload };
  }
  return null;
}
