/** Напиток в водном балансе. NULL и «water» — обычная вода. */

export const WATER_DRINKS = ["water", "tea", "coffee"] as const;

export type WaterDrink = (typeof WATER_DRINKS)[number];

export type WaterDrinkParse =
  | { ok: true; drink: "tea" | "coffee" | null }
  | { ok: false; error: string };

const LABELS: Record<WaterDrink, string> = {
  water: "Вода",
  tea: "Чай",
  coffee: "Кофе",
};

export function waterDrinkLabel(drink: string | null | undefined): string {
  if (drink === "tea" || drink === "coffee" || drink === "water") return LABELS[drink];
  return LABELS.water;
}

/** Старые клиенты поле не шлют: это вода. Чужое значение не записываем. */
export function parseWaterDrink(value: unknown): WaterDrinkParse {
  if (value == null || value === "" || value === "water") return { ok: true, drink: null };
  if (value === "tea" || value === "coffee") return { ok: true, drink: value };
  return { ok: false, error: "Напиток: вода, чай или кофе" };
}
