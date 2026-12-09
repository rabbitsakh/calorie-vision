/**
 * Каталог нарядов маскота. Покупка не предусмотрена: наряд только за дело в приложении.
 * В REWARD_DEFS и COLLECTION_ITEMS эти id не входят и в сундук не кладутся.
 */

import { badgeDef } from "@/lib/badges";
import {
  HOLIDAY_OUTFIT_IDS,
  MASCOT_ART_FULL_POSES,
  MASCOT_OUTFIT_IDS,
  MASCOT_OUTFIT_POSES,
  isMascotOutfitId,
  type HolidayOutfitId,
  type MascotOutfitId,
  type SecretOutfitId,
} from "@/lib/mascot-skin";
import type { MascotArtPoseId } from "@/lib/mascot-art";

export type OutfitGroup = "achievement" | "streak" | "chest" | "collection" | "season" | "holiday";

export type OutfitRule =
  | { kind: "badge"; badgeKey: string }
  | { kind: "chests"; need: number }
  | { kind: "sakhalin"; need: number }
  | { kind: "season"; season: "dedmoroz" | "skier" | "rain"; need: number };

export type OutfitDef = {
  id: MascotOutfitId;
  title: string;
  group: Exclude<OutfitGroup, "holiday">;
  hint: string;
  rule: OutfitRule;
  poses: readonly MascotArtPoseId[];
  /** Куда ведёт «Как получить». */
  actionHref: string;
};

export type HolidayOutfitDef = {
  id: HolidayOutfitId;
  title: string;
  group: "holiday";
  hint: string;
  poses: readonly MascotArtPoseId[];
  actionHref: string;
};

export const OUTFIT_GROUP_ORDER: readonly OutfitGroup[] = [
  "achievement",
  "streak",
  "chest",
  "collection",
  "season",
  "holiday",
];

export const OUTFIT_GROUP_LABELS: Record<OutfitGroup, string> = {
  achievement: "За достижения",
  streak: "За серию",
  chest: "За сундуки",
  collection: "За коллекцию",
  season: "Сезонные",
  holiday: "Праздничные",
};

export type WardrobeEquipped = "auto" | "default" | MascotOutfitId | SecretOutfitId | HolidayOutfitId;

function badgeHint(badgeKey: string): string {
  const def = badgeDef(badgeKey);
  return def ? `Значок «${def.title}»` : "Значок недоступен";
}

function badgeOutfit(
  id: MascotOutfitId,
  title: string,
  group: "achievement" | "streak",
  badgeKey: string,
  actionHref: string,
): OutfitDef {
  return {
    id,
    title,
    group,
    hint: badgeHint(badgeKey),
    rule: { kind: "badge", badgeKey },
    poses: MASCOT_OUTFIT_POSES[id],
    actionHref,
  };
}

const DEFS: Record<MascotOutfitId, OutfitDef> = {
  sport: badgeOutfit("sport", "Спортсмен", "achievement", "gym_first", "/workouts"),
  swimmer: badgeOutfit("swimmer", "Пловец", "achievement", "water_7", "/ration"),
  chef: badgeOutfit("chef", "Повар", "achievement", "meals_50", "/ration"),
  scientist: badgeOutfit("scientist", "Учёный", "achievement", "week_on_target", "/ration"),
  detective: badgeOutfit("detective", "Детектив", "achievement", "challenges_1", "/ration"),
  hiker: badgeOutfit("hiker", "Турист", "achievement", "weight_10", "/weight"),
  biker: badgeOutfit("biker", "Байкер", "achievement", "gym_10", "/workouts"),
  pajama: badgeOutfit("pajama", "Соня", "streak", "streak_7", "/ration"),
  hero: badgeOutfit("hero", "Супергерой", "streak", "streak_30", "/ration"),
  gardener: {
    id: "gardener",
    title: "Садовник",
    group: "chest",
    hint: "10 открытых сундуков листков",
    rule: { kind: "chests", need: 10 },
    poses: MASCOT_OUTFIT_POSES.gardener,
    actionHref: "/ration",
  },
  artist: {
    id: "artist",
    title: "Художник",
    group: "chest",
    hint: "25 открытых сундуков листков",
    rule: { kind: "chests", need: 25 },
    poses: MASCOT_OUTFIT_POSES.artist,
    actionHref: "/ration",
  },
  fisher: {
    id: "fisher",
    title: "Рыбак",
    group: "collection",
    hint: "4 предмета набора «Море»",
    rule: { kind: "sakhalin", need: 4 },
    poses: MASCOT_OUTFIT_POSES.fisher,
    actionHref: "/collection",
  },
  sailor: {
    id: "sailor",
    title: "Моряк",
    group: "collection",
    hint: "Набор «Море» собран",
    rule: { kind: "sakhalin", need: 8 },
    poses: MASCOT_OUTFIT_POSES.sailor,
    actionHref: "/collection",
  },
  dedmoroz: {
    id: "dedmoroz",
    title: "Дед Мороз",
    group: "season",
    hint: "3 дня с едой, 20 дек — 10 янв",
    rule: { kind: "season", season: "dedmoroz", need: 3 },
    poses: MASCOT_OUTFIT_POSES.dedmoroz,
    actionHref: "/ration",
  },
  skier: {
    id: "skier",
    title: "Лыжник",
    group: "season",
    hint: "5 тренировок зимой",
    rule: { kind: "season", season: "skier", need: 5 },
    poses: MASCOT_OUTFIT_POSES.skier,
    actionHref: "/workouts",
  },
  rain: {
    id: "rain",
    title: "Дождевик",
    group: "season",
    hint: "7 дней воды от 1,5 л, 1 сен — 31 окт",
    rule: { kind: "season", season: "rain", need: 7 },
    poses: MASCOT_OUTFIT_POSES.rain,
    actionHref: "/ration",
  },
};

export const OUTFIT_DEFS: readonly OutfitDef[] = MASCOT_OUTFIT_IDS.map((id) => DEFS[id]);

const HOLIDAY_COPY: Record<HolidayOutfitId, { title: string; hint: string; actionHref: string }> = {
  newyear: {
    title: "Новый год",
    hint: "Запишите еду 31 декабря или 1 января",
    actionHref: "/ration",
  },
  feb23: {
    title: "23 февраля",
    hint: "Запишите еду 23 февраля",
    actionHref: "/ration",
  },
  march8: {
    title: "8 марта",
    hint: "Запишите еду 8 марта",
    actionHref: "/ration",
  },
  halloween: {
    title: "Хэллоуин",
    hint: "Запишите еду 31 октября",
    actionHref: "/ration",
  },
  birthday: {
    title: "День рождения",
    hint: "Укажите день рождения в профиле и запишите еду в этот день",
    actionHref: "/profile#birthday",
  },
};

export const HOLIDAY_DEFS: readonly HolidayOutfitDef[] = HOLIDAY_OUTFIT_IDS.map((id) => ({
  id,
  title: HOLIDAY_COPY[id].title,
  group: "holiday" as const,
  hint: HOLIDAY_COPY[id].hint,
  poses: MASCOT_ART_FULL_POSES,
  actionHref: HOLIDAY_COPY[id].actionHref,
}));

const BY_ID = new Map(OUTFIT_DEFS.map((def) => [def.id, def]));
const HOLIDAY_BY_ID = new Map(HOLIDAY_DEFS.map((def) => [def.id, def]));

export function outfitById(id: MascotOutfitId): OutfitDef {
  return BY_ID.get(id) ?? DEFS[id];
}

export function holidayById(id: HolidayOutfitId): HolidayOutfitDef {
  return HOLIDAY_BY_ID.get(id) ?? HOLIDAY_DEFS[0]!;
}

export function isSeasonalOutfit(id: string): id is MascotOutfitId {
  return isMascotOutfitId(id) && outfitById(id).group === "season";
}

export function outfitSeenKey(id: MascotOutfitId | SecretOutfitId | HolidayOutfitId): string {
  return `outfit:${id}`;
}

/** Мелкий текст под переключателем «Авто». */
export const AUTO_WEAR_HINT = "Сам меняет наряд к моменту дня, если он у вас есть";

/** «Авто · сейчас Соня», если ситуация нашлась, иначе «Авто · Зима». */
export function autoWearLabel(situationTitle: string | null | undefined, seasonLabel: string): string {
  const title = situationTitle?.trim();
  if (title) return `Авто · сейчас ${title}`;
  return `Авто · ${seasonLabel}`;
}

export function formatOutfitProgress(
  id: MascotOutfitId,
  progress: { have: number; need: number },
): string {
  const rule = outfitById(id).rule;
  if (rule.kind === "badge") {
    return progress.have >= progress.need ? "Значок открыт" : "Значок ещё не открыт";
  }
  if (rule.kind === "chests") return `${progress.have} из ${progress.need} сундуков`;
  if (rule.kind === "sakhalin") return `${progress.have} из ${progress.need} предметов`;
  if (rule.season === "skier") return `${progress.have} из ${progress.need} тренировок`;
  return `${progress.have} из ${progress.need} дней`;
}
