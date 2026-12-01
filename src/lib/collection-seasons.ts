/**
 * Сезоны коллекции. Шансы сундука не живут здесь:
 * сезон только говорит, можно ли сейчас выдать сезонный предмет.
 */

import { toDateKeyTz } from "@/lib/dates";
import { pluralDays } from "@/lib/russian-text";

export type CollectionSeason = {
  key: string;
  title: string;
  /** Месяц и день начала, каждый год. */
  startMonth: number;
  startDay: number;
  /** Месяц конца. День февраля — последний день месяца, включая 29. */
  endMonth: number;
  endDay: number | "last";
  itemKeys: readonly string[];
};

export const COLLECTION_SEASONS: readonly CollectionSeason[] = [
  {
    key: "winter",
    title: "Зима",
    startMonth: 12,
    startDay: 1,
    endMonth: 2,
    endDay: "last",
    itemKeys: ["winter_snow", "winter_mitten", "winter_ice", "winter_aurora"],
  },
];

export type SeasonState = {
  season: CollectionSeason;
  active: boolean;
  start: string;
  end: string;
  /** Сколько календарных дней сезона ещё впереди, включая сегодня. Вне сезона null. */
  daysLeft: number | null;
};

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function dateKey(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`;
}

function parts(key: string): { year: number; month: number; day: number } | null {
  const match = DATE_KEY.exec(key);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function lastDay(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function endDay(season: CollectionSeason, year: number): number {
  if (season.endDay === "last") return lastDay(year, season.endMonth);
  return Math.min(season.endDay, lastDay(year, season.endMonth));
}

function windowAround(season: CollectionSeason, today: string): { start: string; end: string; active: boolean } | null {
  const now = parts(today);
  if (!now) return null;
  let upcoming: { start: string; end: string } | null = null;
  for (const year of [now.year - 1, now.year, now.year + 1, now.year + 2]) {
    const start = dateKey(year, season.startMonth, season.startDay);
    const endYear = season.startMonth > season.endMonth ? year + 1 : year;
    const end = dateKey(endYear, season.endMonth, endDay(season, endYear));
    if (today >= start && today <= end) return { start, end, active: true };
    if (start > today && (!upcoming || start < upcoming.start)) upcoming = { start, end };
  }
  if (!upcoming) return null;
  return { ...upcoming, active: false };
}

export function seasonStateOn(dateKeyValue: string, season: CollectionSeason = COLLECTION_SEASONS[0]!): SeasonState | null {
  const span = windowAround(season, dateKeyValue);
  if (!span) return null;
  return {
    season,
    active: span.active,
    start: span.start,
    end: span.end,
    daysLeft: span.active ? daysBetween(dateKeyValue, span.end) + 1 : null,
  };
}

export function activeSeason(dateKeyValue: string): CollectionSeason | null {
  for (const season of COLLECTION_SEASONS) {
    const state = seasonStateOn(dateKeyValue, season);
    if (state?.active) return season;
  }
  return null;
}

export function seasonStateAt(
  now: Date,
  timeZone?: string | null,
  season: CollectionSeason = COLLECTION_SEASONS[0]!,
): SeasonState | null {
  return seasonStateOn(toDateKeyTz(now, timeZone), season);
}

function daysBetween(start: string, end: string): number {
  const a = parts(start);
  const b = parts(end);
  if (!a || !b) return 0;
  const ms = Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day);
  return Math.round(ms / 86_400_000);
}

export function describeSeason(state: SeasonState, itemTitles: string[]): string {
  const things = itemTitles.filter(Boolean);
  const list = things.length > 0 ? `Можно получить: ${things.join(", ")}.` : "Сезонные вещи могут выпасть из сундука.";
  if (!state.active || state.daysLeft == null) {
    return `${state.season.title} с 1 декабря по конец февраля. ${list} Для набора они не нужны.`;
  }
  if (state.daysLeft <= 1) {
    return `${list} Сегодня последний день.`;
  }
  return `${list} Ещё ${state.daysLeft} ${pluralDays(state.daysLeft)}.`;
}
