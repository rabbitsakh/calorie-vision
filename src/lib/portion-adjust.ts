export const PORTION_MIN_G = 10;
export const PORTION_MAX_G = 1000;
export const PORTION_STEP_G = 5;

export const PORTION_FACTORS = [
  { id: "half", label: "½", factor: 0.5 },
  { id: "one-half", label: "×1,5", factor: 1.5 },
  { id: "double", label: "×2", factor: 2 },
] as const;

export type PortionMacros = {
  calories: number;
  protein?: number;
  fat?: number;
  carbs?: number;
  fiber?: number;
  sugar?: number;
};

function scaleOptional(value: number | undefined, ratio: number): number | undefined {
  if (value == null || !Number.isFinite(value)) return undefined;
  return Math.round(value * ratio * 10) / 10;
}

export function clampPortionGrams(grams: number, snap = false): number {
  const rounded = snap ? Math.round(grams / PORTION_STEP_G) * PORTION_STEP_G : Math.round(grams);
  if (!Number.isFinite(rounded)) return PORTION_MIN_G;
  return Math.min(PORTION_MAX_G, Math.max(PORTION_MIN_G, rounded));
}

/** Множитель от исходных граммов, не от уже изменённого поля. */
export function gramsFromFactor(baselineGrams: number, factor: number): number {
  return clampPortionGrams(baselineGrams * factor);
}

export function gramsFromDelta(currentGrams: number, delta: number): number {
  return clampPortionGrams(currentGrams + delta);
}

export function scalePortionFromBaseline(
  baseline: PortionMacros & { portionGrams: number },
  nextGrams: number,
): (PortionMacros & { portionGrams: number }) | null {
  if (!Number.isFinite(nextGrams) || nextGrams <= 0) return null;
  if (!Number.isFinite(baseline.portionGrams) || baseline.portionGrams <= 0) return null;
  const ratio = nextGrams / baseline.portionGrams;
  return {
    portionGrams: nextGrams,
    calories: Math.max(0, Math.round(baseline.calories * ratio)),
    protein: scaleOptional(baseline.protein, ratio),
    fat: scaleOptional(baseline.fat, ratio),
    carbs: scaleOptional(baseline.carbs, ratio),
    fiber: scaleOptional(baseline.fiber, ratio),
    sugar: scaleOptional(baseline.sugar, ratio),
  };
}

/** Когда граммов нет, множитель считается от исходных КБЖУ. */
export function scaleMacrosByFactor(baseline: PortionMacros, factor: number): PortionMacros {
  return {
    calories: Math.max(0, Math.round(baseline.calories * factor)),
    protein: scaleOptional(baseline.protein, factor),
    fat: scaleOptional(baseline.fat, factor),
    carbs: scaleOptional(baseline.carbs, factor),
    fiber: scaleOptional(baseline.fiber, factor),
    sugar: scaleOptional(baseline.sugar, factor),
  };
}
