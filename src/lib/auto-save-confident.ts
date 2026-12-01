export type ConfidenceBand = "high" | "medium" | "low";

export type AutoSaveConfidentInput = {
  enabled: boolean;
  tone: ConfidenceBand | null;
  dishCount: number;
  hasAllergen: boolean;
};

/**
 * Сразу писать в дневник только одно блюдо с высокой уверенностью,
 * без аллергенов и только если настройка включена.
 * Пороги уверенности сюда не входят: тон считает существующий getConfidenceTone.
 */
export function shouldAutoSaveConfident(input: AutoSaveConfidentInput): boolean {
  if (!input.enabled) return false;
  if (input.tone !== "high") return false;
  if (input.dishCount !== 1) return false;
  if (input.hasAllergen) return false;
  return true;
}
