import type { DayTemplateMeal } from "@/lib/day-templates";

export type TemplateScope = "day" | "meal";

export type MealTemplateBody = {
  scope?: TemplateScope;
  mealType?: string | null;
  meals: DayTemplateMeal[];
};

/** Старый шаблон без scope — это весь день. */
export function readTemplateScope(payload: unknown): TemplateScope {
  if (!payload || typeof payload !== "object") return "day";
  return (payload as { scope?: unknown }).scope === "meal" ? "meal" : "day";
}

export function readTemplateMealType(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const value = (payload as { mealType?: unknown }).mealType;
  return typeof value === "string" && value.trim() ? value : null;
}

export function buildDayTemplatePayload(meals: DayTemplateMeal[]): MealTemplateBody {
  return { meals };
}

export function buildMealTemplatePayload(
  meals: DayTemplateMeal[],
  mealType: string,
): MealTemplateBody {
  return { scope: "meal", mealType, meals };
}

/**
 * Дневной шаблон оставляет приёмы как были.
 * Набор приёма вставляется в текущий слот (по времени), иначе в свой mealType.
 */
export function mealsForTemplateInsert(
  template: MealTemplateBody,
  targetMealType: string | null,
): DayTemplateMeal[] {
  if (readTemplateScope(template) !== "meal") {
    return template.meals.map((meal) => ({ ...meal }));
  }
  const slot = targetMealType ?? readTemplateMealType(template);
  return template.meals.map((meal) => ({ ...meal, mealType: slot }));
}
