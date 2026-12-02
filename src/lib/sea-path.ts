/**
 * Морской путь. Точки только вперёд, по числу активных дней.
 * Геолокация не нужна: путь доступен всем, как набор коллекции.
 *
 * Наклейки уже открытого набора кладём на пройденные точки.
 * Дни и состав те же, что были у прежних остановок:
 * остров и звезда берега — Бухта;
 * волна, маяк, краб и ламинария — Маяк;
 * сопка — Острова;
 * вулкан — Вулкан.
 * Состав набора не меняется и этим экраном не выдаётся.
 */

import { pluralDays } from "@/lib/russian-text";

export type SeaStopId = "bay" | "lighthouse" | "islands" | "volcano";

export type SeaStop = {
  id: SeaStopId;
  city: string;
  /** Родительный: «до Бухты». */
  cityTo: string;
  days: number;
  /** Проценты на карте: север вверху. */
  x: number;
  y: number;
  stickers: readonly string[];
};

export const SEA_STOPS: readonly SeaStop[] = [
  {
    id: "bay",
    city: "Бухта",
    cityTo: "Бухты",
    days: 1,
    x: 22,
    y: 80,
    stickers: ["sakh_island", "sakh_star"],
  },
  {
    id: "lighthouse",
    city: "Маяк",
    cityTo: "Маяка",
    days: 10,
    x: 40,
    y: 52,
    stickers: ["sakh_wave", "sakh_light", "sakh_crab", "sakh_kelp"],
  },
  {
    id: "islands",
    city: "Острова",
    cityTo: "Островов",
    days: 30,
    x: 78,
    y: 38,
    stickers: ["sakh_hill"],
  },
  {
    id: "volcano",
    city: "Вулкан",
    cityTo: "Вулкана",
    days: 60,
    x: 54,
    y: 19,
    stickers: ["sakh_volcano"],
  },
] as const;

export type SeaPathProgress = {
  totalDays: number;
  reached: SeaStop[];
  current: SeaStop | null;
  next: SeaStop | null;
  daysUntilNext: number | null;
  line: string;
};

function cleanDays(totalDays: number): number {
  if (!Number.isFinite(totalDays) || totalDays <= 0) return 0;
  return Math.floor(totalDays);
}

export function seaPathProgress(totalDays: number): SeaPathProgress {
  const days = cleanDays(totalDays);
  const reached = SEA_STOPS.filter((stop) => days >= stop.days);
  const current = reached.length > 0 ? reached[reached.length - 1]! : null;
  const next = SEA_STOPS.find((stop) => days < stop.days) ?? null;
  const daysUntilNext = next ? next.days - days : null;
  let line = "Вулкан · путь пройден";
  if (next && daysUntilNext != null) {
    line = `ещё ${daysUntilNext} ${pluralDays(daysUntilNext)} до ${next.cityTo}`;
  } else if (current) {
    line = `${current.city} · путь пройден`;
  }
  return { totalDays: days, reached, current, next, daysUntilNext, line };
}

/** Наклейки точки, которые уже есть у человека. На будущих точках не показываем. */
export function stickersOnStop(stop: SeaStop, ownedKeys: readonly string[]): string[] {
  const owned = new Set(ownedKeys);
  return stop.stickers.filter((key) => owned.has(key));
}
