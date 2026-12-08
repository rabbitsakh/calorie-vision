/**
 * Рост телосложения маскота.
 * Очки = дни с записями + завершённые тренировки. От веса не зависит.
 * Пороги: Пухляш 0, Разминка 7, В форме 30, Атлет 90.
 * Стадия не падает: если в гардеробе уже записана более старшая, показываем её.
 *
 * В uiPrefsJson.wardrobe.growthStage пишем fit1|fit2|fit3|fit4.
 * Это свободная строка внутри JSON, не поле Prisma: миграция не нужна.
 * Старый клиент не знает этих значений: его parseGrowthStage вернёт null
 * и откатится к ростку, не упадёт. Уже записанные sprout|bush|tree
 * читаются как fit1|fit2|fit3.
 */

export type GrowthStage = "fit1" | "fit2" | "fit3" | "fit4";

export const GROWTH_STAGE_START: GrowthStage = "fit1";

const RANK: Record<GrowthStage, number> = { fit1: 0, fit2: 1, fit3: 2, fit4: 3 };

const LEGACY_STAGE: Record<string, GrowthStage> = {
  sprout: "fit1",
  bush: "fit2",
  tree: "fit3",
  fit1: "fit1",
  fit2: "fit2",
  fit3: "fit3",
  fit4: "fit4",
};

const NEXT_AT: Partial<Record<GrowthStage, number>> = {
  fit1: 7,
  fit2: 30,
  fit3: 90,
};

function whole(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

/** Дни с записями и завершённые тренировки складываются. Вес не участвует. */
export function growthPoints(activeDays: number, completedWorkouts = 0): number {
  return whole(activeDays) + whole(completedWorkouts);
}

export function growthStage(points: number): GrowthStage {
  const score = whole(points);
  if (score >= 90) return "fit4";
  if (score >= 30) return "fit3";
  if (score >= 7) return "fit2";
  return "fit1";
}

export function stageRank(stage: GrowthStage): number {
  return RANK[stage];
}

export function maxGrowthStage(current: GrowthStage, stored: GrowthStage | null | undefined): GrowthStage {
  if (!stored || !(stored in RANK)) return current;
  return RANK[stored] > RANK[current] ? stored : current;
}

export function shownGrowthStage(points: number, stored?: GrowthStage | null): GrowthStage {
  return maxGrowthStage(growthStage(points), stored);
}

export function growthStageTitle(stage: GrowthStage): string {
  if (stage === "fit4") return "Атлет";
  if (stage === "fit3") return "В форме";
  if (stage === "fit2") return "Разминка";
  return "Пухляш";
}

/** Мелкая подпись под маскотом: название, «X из Y до следующей стадии» и откуда очки. */
export function growthCaption(points: number, stage: GrowthStage): string {
  const score = whole(points);
  const title = growthStageTitle(stage);
  const source = "дни с записями и тренировки";
  const next = NEXT_AT[stage];
  if (next == null) return `${title} · ${score} · ${source}`;
  return `${title} · ${score} из ${next} до следующей стадии · ${source}`;
}

export function parseGrowthStage(value: unknown): GrowthStage | null {
  if (typeof value !== "string") return null;
  return LEGACY_STAGE[value] ?? null;
}
