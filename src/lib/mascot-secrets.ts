/**
 * Секретные наряды. Условие не попадает в витрину, пока наряд не получен.
 * Выдача живёт в uiPrefsJson.wardrobe.earned, не в UserReward.
 */

import type { SecretOutfitId } from "@/lib/mascot-skin";

export type SecretDef = {
  id: SecretOutfitId;
  title: string;
  /** Короткая фраза «как нашли». Только после получения. */
  found: string;
};

export const SECRET_DEFS: readonly SecretDef[] = [
  {
    id: "earlybird",
    title: "Ранняя пташка",
    found: "Запись еды между 5:00 и 6:00",
  },
  {
    id: "beloved",
    title: "Любимец",
    found: "Десять поглаживаний подряд",
  },
  {
    id: "cashier",
    title: "Кассир",
    found: "Сотня покупок со штрихкодом",
  },
];

const BY_ID = new Map(SECRET_DEFS.map((def) => [def.id, def]));

export function secretById(id: SecretOutfitId): SecretDef {
  return BY_ID.get(id) ?? SECRET_DEFS[0]!;
}

export type SecretItemView = {
  id: SecretOutfitId;
  owned: boolean;
  isNew: boolean;
  /** «?» пока наряд закрыт — без названия и без условия. */
  title: string;
  found: string | null;
};

export function secretItemViews(input: {
  earned: Partial<Record<SecretOutfitId, string>>;
  seenIds: ReadonlySet<string>;
}): SecretItemView[] {
  return SECRET_DEFS.map((def) => {
    const owned = Boolean(input.earned[def.id]);
    return {
      id: def.id,
      owned,
      isNew: owned && !input.seenIds.has(def.id),
      title: owned ? def.title : "?",
      found: owned ? def.found : null,
    };
  });
}

/** Час 5:00–5:59 в поясе человека. 4:59 и 6:00 не считаются. */
export function isEarlybirdInstant(date: Date, timeZone: string): boolean {
  const hour = localHour(date, timeZone);
  return hour === 5;
}

export function isEarlybirdMeal(
  meal: { eatenAt: Date | null | undefined; createdAt: Date },
  timeZone: string,
): boolean {
  const when = meal.eatenAt ?? meal.createdAt;
  if (!(when instanceof Date) || Number.isNaN(when.getTime())) return false;
  return isEarlybirdInstant(when, timeZone);
}

export function cashierUnlocked(barcodeCount: number): boolean {
  if (!Number.isFinite(barcodeCount)) return false;
  return Math.floor(barcodeCount) >= 100;
}

export const BELOVED_PETS_NEED = 10;
export const BELOVED_GAP_MS = 2000;

export type PetChain = { count: number; lastAt: number };

/** Пауза длиннее 2 с обрывает цепочку. Ровно 2 с ещё продолжают. */
export function advancePetChain(
  prev: PetChain | null,
  now: number,
  gapMs = BELOVED_GAP_MS,
  need = BELOVED_PETS_NEED,
): { chain: PetChain; ready: boolean } {
  const at = Number.isFinite(now) ? now : 0;
  if (!prev || !Number.isFinite(prev.lastAt) || !Number.isFinite(prev.count) || at - prev.lastAt > gapMs) {
    return { chain: { count: 1, lastAt: at }, ready: false };
  }
  const count = Math.max(0, Math.floor(prev.count)) + 1;
  return { chain: { count, lastAt: at }, ready: count >= need };
}

/** Повтор не сдвигает дату выдачи. */
export function grantSecret<T extends Partial<Record<SecretOutfitId, string>>>(
  earned: T,
  id: SecretOutfitId,
  today: string,
): { earned: T; added: boolean } {
  if (earned[id]) return { earned, added: false };
  return { earned: { ...earned, [id]: today }, added: true };
}

export function localHour(date: Date, timeZone: string): number | null {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hourCycle: "h23",
      timeZone,
    }).formatToParts(date);
    const hour = Number(parts.find((part) => part.type === "hour")?.value);
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) return null;
    return hour;
  } catch {
    return null;
  }
}
