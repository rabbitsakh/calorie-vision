/**
 * Путь по Сахалину. Точки только вперёд, по числу активных дней.
 * Геолокация не нужна: остров доступен всем, как набор коллекции.
 *
 * Наклейки уже открытого набора кладём на пройденные точки:
 * волна, маяк, краб и ламинария — берег Холмска;
 * сопка — холмы у Поронайска;
 * остров и звезда берега — Южно-Сахалинск;
 * вулкан — север, Оха.
 * Состав набора не меняется и этим экраном не выдаётся.
 */

import { pluralDays } from "@/lib/russian-text";

export type SakhalinStopId = "yuzhno" | "kholmsk" | "poronaysk" | "okha";

export type SakhalinStop = {
  id: SakhalinStopId;
  city: string;
  /** Родительный: «до Поронайска». */
  cityTo: string;
  days: number;
  /** Проценты на карте: север вверху. */
  x: number;
  y: number;
  stickers: readonly string[];
};

export const SAKHALIN_STOPS: readonly SakhalinStop[] = [
  {
    id: "yuzhno",
    city: "Южно-Сахалинск",
    cityTo: "Южно-Сахалинска",
    days: 1,
    x: 31,
    y: 84,
    stickers: ["sakh_island", "sakh_star"],
  },
  {
    id: "kholmsk",
    city: "Холмск",
    cityTo: "Холмска",
    days: 10,
    x: 40,
    y: 63,
    stickers: ["sakh_wave", "sakh_light", "sakh_crab", "sakh_kelp"],
  },
  {
    id: "poronaysk",
    city: "Поронайск",
    cityTo: "Поронайска",
    days: 30,
    x: 68,
    y: 39,
    stickers: ["sakh_hill"],
  },
  {
    id: "okha",
    city: "Оха",
    cityTo: "Охи",
    days: 60,
    x: 50,
    y: 7,
    stickers: ["sakh_volcano"],
  },
] as const;

export type SakhalinProgress = {
  totalDays: number;
  reached: SakhalinStop[];
  current: SakhalinStop | null;
  next: SakhalinStop | null;
  daysUntilNext: number | null;
  line: string;
};

function cleanDays(totalDays: number): number {
  if (!Number.isFinite(totalDays) || totalDays <= 0) return 0;
  return Math.floor(totalDays);
}

export function sakhalinProgress(totalDays: number): SakhalinProgress {
  const days = cleanDays(totalDays);
  const reached = SAKHALIN_STOPS.filter((stop) => days >= stop.days);
  const current = reached.length > 0 ? reached[reached.length - 1]! : null;
  const next = SAKHALIN_STOPS.find((stop) => days < stop.days) ?? null;
  const daysUntilNext = next ? next.days - days : null;
  let line = "Оха · путь пройден";
  if (next && daysUntilNext != null) {
    line = `ещё ${daysUntilNext} ${pluralDays(daysUntilNext)} до ${next.cityTo}`;
  } else if (current) {
    line = `${current.city} · путь пройден`;
  }
  return { totalDays: days, reached, current, next, daysUntilNext, line };
}

/** Наклейки точки, которые уже есть у человека. На будущих точках не показываем. */
export function stickersOnStop(stop: SakhalinStop, ownedKeys: readonly string[]): string[] {
  const owned = new Set(ownedKeys);
  return stop.stickers.filter((key) => owned.has(key));
}
