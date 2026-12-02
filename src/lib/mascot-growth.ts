/**
 * Рост маскота по числу активных дней за всё время.
 * Стадия не падает: если в гардеробе уже записана более старшая, показываем её.
 */

export type GrowthStage = "sprout" | "bush" | "tree";

const RANK: Record<GrowthStage, number> = { sprout: 0, bush: 1, tree: 2 };

export function growthStage(totalDays: number): GrowthStage {
  const days = Number.isFinite(totalDays) ? Math.floor(totalDays) : 0;
  if (days >= 30) return "tree";
  if (days >= 7) return "bush";
  return "sprout";
}

export function stageRank(stage: GrowthStage): number {
  return RANK[stage];
}

export function maxGrowthStage(current: GrowthStage, stored: GrowthStage | null | undefined): GrowthStage {
  if (!stored || !(stored in RANK)) return current;
  return RANK[stored] > RANK[current] ? stored : current;
}

export function shownGrowthStage(totalDays: number, stored?: GrowthStage | null): GrowthStage {
  return maxGrowthStage(growthStage(totalDays), stored);
}

export function growthStageTitle(stage: GrowthStage): string {
  if (stage === "tree") return "Деревце";
  if (stage === "bush") return "Кустик";
  return "Росток";
}

/** Мелкая подпись под маскотом. «Дней» здесь — про цель стадии, как в ТЗ. */
export function growthCaption(totalDays: number, stage: GrowthStage): string {
  const days = Number.isFinite(totalDays) ? Math.max(0, Math.floor(totalDays)) : 0;
  if (stage === "tree") return `Деревце · ${days} дней`;
  if (stage === "bush") return `Кустик · ${days} из 30 дней до деревца`;
  return `Росток · ${days} из 7 дней до кустика`;
}

export function parseGrowthStage(value: unknown): GrowthStage | null {
  if (value === "sprout" || value === "bush" || value === "tree") return value;
  return null;
}
