/**
 * Каталог нарядов маскота. Покупка не предусмотрена: наряд только за дело в приложении.
 * В REWARD_DEFS и COLLECTION_ITEMS эти id не входят и в сундук не кладутся.
 */

import { badgeDef } from "@/lib/badges";
import {
  MASCOT_OUTFIT_IDS,
  MASCOT_OUTFIT_POSES,
  isMascotOutfitId,
  type MascotOutfitId,
  type SecretOutfitId,
} from "@/lib/mascot-skin";
import type { MascotArtPoseId } from "@/lib/mascot-art";

export type OutfitGroup = "achievement" | "streak" | "chest" | "collection" | "season";

export type OutfitRule =
  | { kind: "badge"; badgeKey: string }
  | { kind: "chests"; need: number }
  | { kind: "sakhalin"; need: number }
  | { kind: "season"; season: "dedmoroz" | "skier" | "rain"; need: number };

export type OutfitDef = {
  id: MascotOutfitId;
  title: string;
  group: OutfitGroup;
  hint: string;
  rule: OutfitRule;
  poses: readonly MascotArtPoseId[];
  /** Куда ведёт «Как получить». */
  actionHref: string;
};

export const OUTFIT_GROUP_ORDER: readonly OutfitGroup[] = [
  "achievement",
  "streak",
  "chest",
  "collection",
  "season",
];

export const OUTFIT_GROUP_LABELS: Record<OutfitGroup, string> = {
  achievement: "За достижения",
  streak: "За серию",
  chest: "За сундуки",
  collection: "За коллекцию",
  season: "Сезонные",
};

export type WardrobeEquipped = "auto" | "default" | MascotOutfitId | SecretOutfitId;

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
    hint: "4 предмета набора «Сахалин»",
    rule: { kind: "sakhalin", need: 4 },
    poses: MASCOT_OUTFIT_POSES.fisher,
    actionHref: "/collection",
  },
  sailor: {
    id: "sailor",
    title: "Моряк",
    group: "collection",
    hint: "Набор «Сахалин» собран",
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

const BY_ID = new Map(OUTFIT_DEFS.map((def) => [def.id, def]));

export function outfitById(id: MascotOutfitId): OutfitDef {
  return BY_ID.get(id) ?? DEFS[id];
}

export function isSeasonalOutfit(id: string): id is MascotOutfitId {
  return isMascotOutfitId(id) && outfitById(id).group === "season";
}

export function outfitSeenKey(id: MascotOutfitId | SecretOutfitId): string {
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
