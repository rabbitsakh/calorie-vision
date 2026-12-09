/**
 * Чистые правила гардероба. Prisma здесь нет: факты собирает /api/wardrobe.
 * Сезонный наряд, однажды записанный в earned, остаётся навсегда.
 */

import { badgeDef } from "@/lib/badges";
import { toDateKeyTz } from "@/lib/dates";
import {
  GROWTH_STAGE_START,
  growthCaption,
  growthPoints,
  shownGrowthStage,
  type GrowthStage,
} from "@/lib/mascot-growth";
import {
  HOLIDAY_DEFS,
  OUTFIT_DEFS,
  isSeasonalOutfit,
  type OutfitDef,
  type OutfitGroup,
  type WardrobeEquipped,
} from "@/lib/mascot-outfits";
import { unlockedScenes, type SceneChoice, type SceneId } from "@/lib/mascot-scenes";
import { secretItemViews, type SecretItemView } from "@/lib/mascot-secrets";
import { displayedAutoSkin } from "@/lib/mascot-art";
import {
  isIllustratedOutfitId,
  isSecretOutfitId,
  type HolidayOutfitId,
  type MascotOutfitId,
  type MascotSkinId,
  type SecretOutfitId,
} from "@/lib/mascot-skin";

export type SeasonKind = "dedmoroz" | "skier" | "rain";

export type SeasonWindow = {
  kind: SeasonKind;
  active: boolean;
  start: string;
  end: string;
  /** Когда окно откроется в следующий раз. Внутри окна совпадает с start. */
  returnsOn: string;
};

export type WardrobeFacts = {
  timeZone: string;
  badgeKeys: readonly string[];
  openedChests: number;
  /** Сколько базовых предметов набора «Море» уже есть. Сезонные и завершающие не считаются. */
  sakhalinBaseOwned: number;
  /** Разные дни с едой в текущем окне. Вне окна API передаёт 0, функция всё равно обнуляет. */
  dedmorozMealDays: number;
  skierWorkouts: number;
  rainWaterDays: number;
  earned: Partial<Record<MascotOutfitId | SecretOutfitId | HolidayOutfitId, string>>;
};

export type OutfitEval = {
  id: MascotOutfitId;
  owned: boolean;
  progress: { have: number; need: number };
};

const MONTHS_RU = [
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря",
] as const;

export function wardrobeTimeZone(timeZone: string | null | undefined): string {
  const value = timeZone?.trim() || "Europe/Moscow";
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: value }).format(0);
    return value;
  } catch {
    return "Europe/Moscow";
  }
}

export function localDateKey(now: Date, timeZone: string): string {
  return toDateKeyTz(now, wardrobeTimeZone(timeZone));
}

function leapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function februaryEnd(year: number): string {
  return `${year}-02-${leapYear(year) ? "29" : "28"}`;
}

function yearOf(dateKey: string): number {
  return Number(dateKey.slice(0, 4));
}

function monthDay(dateKey: string): string {
  return dateKey.slice(5);
}

/** Одно окно через Новый год, а не два отдельных. */
export function seasonWindow(kind: SeasonKind, today: string): SeasonWindow {
  const year = yearOf(today);
  const md = monthDay(today);

  if (kind === "dedmoroz") {
    if (md >= "12-20") {
      return windowOf(kind, true, `${year}-12-20`, `${year + 1}-01-10`);
    }
    if (md <= "01-10") {
      return windowOf(kind, true, `${year - 1}-12-20`, `${year}-01-10`);
    }
    return windowOf(kind, false, `${year}-12-20`, `${year + 1}-01-10`);
  }

  if (kind === "skier") {
    if (md >= "12-01") {
      return windowOf(kind, true, `${year}-12-01`, februaryEnd(year + 1));
    }
    const end = februaryEnd(year);
    if (today >= `${year}-01-01` && today <= end) {
      return windowOf(kind, true, `${year - 1}-12-01`, end);
    }
    return windowOf(kind, false, `${year}-12-01`, februaryEnd(year + 1));
  }

  const start = `${year}-09-01`;
  const end = `${year}-10-31`;
  if (today >= start && today <= end) return windowOf(kind, true, start, end);
  if (today < start) return windowOf(kind, false, start, end);
  return windowOf("rain", false, `${year + 1}-09-01`, `${year + 1}-10-31`);
}

function windowOf(kind: SeasonKind, active: boolean, start: string, end: string): SeasonWindow {
  return { kind, active, start, end, returnsOn: start };
}

export function formatRuDayMonth(dateKey: string): string {
  const month = Number(dateKey.slice(5, 7));
  const day = Number(dateKey.slice(8, 10));
  const name = MONTHS_RU[month - 1] ?? "";
  return `${day} ${name}`;
}

export type SeasonCopy = {
  active: boolean;
  rangeLabel: string;
  returnsLabel: string | null;
};

export function seasonCopy(kind: SeasonKind, today: string): SeasonCopy {
  const window = seasonWindow(kind, today);
  return {
    active: window.active,
    rangeLabel: `${formatRuDayMonth(window.start)} — ${formatRuDayMonth(window.end)}`,
    returnsLabel: window.active ? null : `Вернётся ${formatRuDayMonth(window.returnsOn)}`,
  };
}

export function emptyWardrobeFacts(timeZone = "Europe/Moscow"): WardrobeFacts {
  return {
    timeZone,
    badgeKeys: [],
    openedChests: 0,
    sakhalinBaseOwned: 0,
    dedmorozMealDays: 0,
    skierWorkouts: 0,
    rainWaterDays: 0,
    earned: {},
  };
}

function clamp(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.floor(value);
}

function seasonCount(facts: WardrobeFacts, kind: SeasonKind): number {
  if (kind === "dedmoroz") return clamp(facts.dedmorozMealDays);
  if (kind === "skier") return clamp(facts.skierWorkouts);
  return clamp(facts.rainWaterDays);
}

function evalOne(def: OutfitDef, facts: WardrobeFacts, today: string, badges: ReadonlySet<string>): OutfitEval {
  const rule = def.rule;
  if (rule.kind === "badge") {
    const known = Boolean(badgeDef(rule.badgeKey));
    const owned = known && badges.has(rule.badgeKey);
    return { id: def.id, owned, progress: { have: owned ? 1 : 0, need: 1 } };
  }
  if (rule.kind === "chests") {
    const have = Math.min(rule.need, clamp(facts.openedChests));
    return { id: def.id, owned: clamp(facts.openedChests) >= rule.need, progress: { have, need: rule.need } };
  }
  if (rule.kind === "sakhalin") {
    const have = Math.min(rule.need, clamp(facts.sakhalinBaseOwned));
    return {
      id: def.id,
      owned: clamp(facts.sakhalinBaseOwned) >= rule.need,
      progress: { have, need: rule.need },
    };
  }

  const window = seasonWindow(rule.season, today);
  const earned = isSeasonalOutfit(def.id) && Boolean(facts.earned[def.id]);
  const raw = window.active ? seasonCount(facts, rule.season) : 0;
  const owned = earned || (window.active && raw >= rule.need);
  const have = owned ? rule.need : Math.min(rule.need, raw);
  return { id: def.id, owned, progress: { have, need: rule.need } };
}

export function evaluateOutfits(facts: WardrobeFacts, now: Date): OutfitEval[] {
  const today = localDateKey(now, facts.timeZone);
  const badges = new Set(facts.badgeKeys);
  return OUTFIT_DEFS.map((def) => evalOne(def, facts, today, badges));
}

export type WardrobeItemView = {
  id: MascotOutfitId | HolidayOutfitId;
  title: string;
  group: OutfitGroup;
  hint: string;
  owned: boolean;
  isNew: boolean;
  earnedAt: string | null;
  progress: { have: number; need: number } | null;
  actionHref: string;
  season: SeasonCopy | null;
};

export type GrowthView = {
  stage: GrowthStage;
  totalDays: number;
  /** Дни с записями плюс завершённые тренировки. */
  points: number;
  caption: string;
  justAdvanced: boolean;
};

export type SceneView = {
  choice: SceneChoice;
  unlocked: SceneId[];
};

export type WardrobeView = {
  equipped: WardrobeEquipped;
  autoSkin: MascotSkinId;
  today: string;
  items: WardrobeItemView[];
  growth: GrowthView;
  scene: SceneView;
  secrets: SecretItemView[];
};

export function autoSkinForDateKey(today: string): MascotSkinId {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const day = Number(today.slice(8, 10));
  return displayedAutoSkin(new Date(year, month - 1, day, 12, 0, 0));
}

export function buildWardrobeView(input: {
  facts: WardrobeFacts;
  now: Date;
  equipped: WardrobeEquipped;
  seenIds: ReadonlySet<string>;
  totalDays?: number;
  completedWorkouts?: number;
  scene?: SceneChoice;
  growthStage?: GrowthStage;
  justAdvanced?: boolean;
}): WardrobeView {
  const today = localDateKey(input.now, input.facts.timeZone);
  const evals = evaluateOutfits(input.facts, input.now);
  const totalDays = Number.isFinite(input.totalDays) ? Math.max(0, Math.floor(input.totalDays ?? 0)) : 0;
  const completedWorkouts = Number.isFinite(input.completedWorkouts)
    ? Math.max(0, Math.floor(input.completedWorkouts ?? 0))
    : 0;
  const points = growthPoints(totalDays, completedWorkouts);
  const stage = shownGrowthStage(points, input.growthStage ?? GROWTH_STAGE_START);
  const items = evals.map((row) => {
    const def = OUTFIT_DEFS.find((entry) => entry.id === row.id)!;
    const season =
      def.rule.kind === "season" ? seasonCopy(def.rule.season, today) : null;
    const earnedAt =
      def.group === "season" && input.facts.earned[def.id] ? input.facts.earned[def.id]! : null;
    return {
      id: def.id,
      title: def.title,
      group: def.group,
      hint: def.hint,
      owned: row.owned,
      isNew: row.owned && !input.seenIds.has(def.id),
      earnedAt,
      progress: row.owned ? null : row.progress,
      actionHref: def.actionHref,
      season,
    };
  });
  const holidayItems: WardrobeItemView[] = HOLIDAY_DEFS.map((def) => {
    const earnedAt = input.facts.earned[def.id] ?? null;
    const owned = Boolean(earnedAt);
    return {
      id: def.id,
      title: def.title,
      group: "holiday",
      hint: def.hint,
      owned,
      isNew: owned && !input.seenIds.has(def.id),
      earnedAt,
      progress: null,
      actionHref: def.actionHref,
      season: null,
    };
  });
  const ownedIds = evals.filter((row) => row.owned).map((row) => row.id);
  const secrets = secretItemViews({
    earned: input.facts.earned,
    seenIds: input.seenIds,
  });
  return {
    equipped: input.equipped,
    autoSkin: autoSkinForDateKey(today),
    today,
    items: [...items, ...holidayItems],
    growth: {
      stage,
      totalDays,
      points,
      caption: growthCaption(points, stage),
      justAdvanced: Boolean(input.justAdvanced) && stage !== GROWTH_STAGE_START,
    },
    scene: {
      choice: input.scene ?? "auto",
      unlocked: unlockedScenes(ownedIds),
    },
    secrets,
  };
}

/** Какие сезонные наряды пора записать, потому что окно потом закроется. */
export function seasonalEarnUpdates(
  facts: WardrobeFacts,
  now: Date,
): Partial<Record<MascotOutfitId, string>> {
  const today = localDateKey(now, facts.timeZone);
  const updates: Partial<Record<MascotOutfitId, string>> = {};
  for (const row of evaluateOutfits(facts, now)) {
    if (!row.owned || !isSeasonalOutfit(row.id) || facts.earned[row.id]) continue;
    updates[row.id] = today;
  }
  return updates;
}

export function canEquip(view: WardrobeView, equipped: WardrobeEquipped): boolean {
  if (equipped === "auto" || equipped === "default") return true;
  if (!isIllustratedOutfitId(equipped)) return false;
  if (isSecretOutfitId(equipped)) {
    return view.secrets.some((item) => item.id === equipped && item.owned);
  }
  return view.items.some((item) => item.id === equipped && item.owned);
}
