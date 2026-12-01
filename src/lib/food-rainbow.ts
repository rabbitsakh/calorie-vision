/**
 * Радуга тарелки: пять цветов овощей и фруктов за неделю.
 * Цвет берётся из справочника названий. Нет в справочнике — не считаем.
 * Напитки и вода цвета не дают.
 */

export const RAINBOW_ORDER = ["green", "red", "yellow", "orange", "purple"] as const;

export type RainbowColor = (typeof RAINBOW_ORDER)[number];

export const RAINBOW_LABELS: Record<RainbowColor, string> = {
  green: "зелёный",
  red: "красный",
  yellow: "жёлтый",
  orange: "оранжевый",
  purple: "фиолетовый",
};

export type RainbowMeal = {
  name: string;
  fiber?: number | null;
};

const DRINKS = [
  "кофе", "эспрессо", "капучино", "латте", "американо", "чай", "вода", "сок",
  "какао", "компот", "морс", "лимонад", "кола", "квас", "молоко", "ряженк",
  "айран", "смузи", "пиво", "вино", "кефир",
];

const MEAL_WORDS = [
  "салат", "суп", "каша", "борщ", "винегрет", "оливье", "греч", "рис", "куриц",
  "омлет", "творог", "овсян", "макарон", "котлет", "пюре", "хлеб",
];

const PRESETS: Array<{ root: string; colors: RainbowColor[] }> = [
  { root: "борщ", colors: ["red", "green"] },
  { root: "винегрет", colors: ["purple", "orange", "green"] },
  { root: "оливье", colors: ["green", "orange", "yellow"] },
];

const COLOR_ROOTS: Array<{ root: string; color: RainbowColor }> = [
  { root: "капуста красн", color: "purple" },
  { root: "яблоко зелен", color: "green" },
  { root: "яблок зелен", color: "green" },
  { root: "огурец", color: "green" },
  { root: "салат", color: "green" },
  { root: "киви", color: "green" },
  { root: "брокколи", color: "green" },
  { root: "капуст", color: "green" },
  { root: "шпинат", color: "green" },
  { root: "укроп", color: "green" },
  { root: "петруш", color: "green" },
  { root: "кинз", color: "green" },
  { root: "кабач", color: "green" },
  { root: "цукини", color: "green" },
  { root: "авокадо", color: "green" },
  { root: "сельдер", color: "green" },
  { root: "руккол", color: "green" },
  { root: "горошек", color: "green" },
  { root: "зелень", color: "green" },
  { root: "помидор", color: "red" },
  { root: "томат", color: "red" },
  { root: "клубник", color: "red" },
  { root: "малин", color: "red" },
  { root: "вишн", color: "red" },
  { root: "черешн", color: "red" },
  { root: "арбуз", color: "red" },
  { root: "редис", color: "red" },
  { root: "клюкв", color: "red" },
  { root: "гранат", color: "red" },
  { root: "ягод", color: "red" },
  { root: "яблок", color: "red" },
  { root: "банан", color: "yellow" },
  { root: "кукуруз", color: "yellow" },
  { root: "лимон", color: "yellow" },
  { root: "ананас", color: "yellow" },
  { root: "дыня", color: "yellow" },
  { root: "морков", color: "orange" },
  { root: "тыкв", color: "orange" },
  { root: "хурм", color: "orange" },
  { root: "апельсин", color: "orange" },
  { root: "мандарин", color: "orange" },
  { root: "абрикос", color: "orange" },
  { root: "персик", color: "orange" },
  { root: "облепих", color: "orange" },
  { root: "баклажан", color: "purple" },
  { root: "черник", color: "purple" },
  { root: "свекл", color: "purple" },
  { root: "виноград", color: "purple" },
  { root: "слива", color: "purple" },
  { root: "ежевик", color: "purple" },
  { root: "смородин", color: "purple" },
  { root: "инжир", color: "purple" },
];

function normalize(value: string): string {
  return value.trim().toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ");
}

function tokens(value: string): string[] {
  return value.split(/[^a-zа-я0-9]+/i).filter((word) => word.length > 0);
}

/** Напиток или вода, в том числе «яблочный сок». Еда рядом с напитком напитком не считается. */
export function isDrinkMeal(name: string): boolean {
  const normalized = normalize(name);
  if (!DRINKS.some((root) => normalized.includes(root))) return false;
  if (PRESETS.some((preset) => normalized.includes(preset.root))) return false;
  const words = tokens(normalized).filter((word) => !["и", "с", "в", "на"].includes(word));
  const foodWords = words.filter((word) => !DRINKS.some((root) => word.includes(root)));
  if (foodWords.length === 0) return true;
  return !foodWords.some((word) => MEAL_WORDS.some((root) => word.includes(root)));
}

function colorsFromText(name: string): Set<RainbowColor> {
  const found = new Set<RainbowColor>();
  for (const preset of PRESETS) {
    if (name.includes(preset.root)) {
      for (const color of preset.colors) found.add(color);
    }
  }
  for (const row of COLOR_ROOTS) {
    if (name.includes(row.root)) found.add(row.color);
  }
  return found;
}

function colorsOfMeal(meal: RainbowMeal): Set<RainbowColor> {
  const name = normalize(meal.name);
  if (!name || isDrinkMeal(name)) return new Set();
  const colors = colorsFromText(name);
  if (colors.size === 0 && (meal.fiber ?? 0) >= 3 && name.includes("овощ")) {
    colors.add("green");
  }
  return colors;
}

/** Набор собранных цветов. Порядок на экране задаёт RAINBOW_ORDER. */
export function rainbowColors(meals: readonly RainbowMeal[]): Set<RainbowColor> {
  const found = new Set<RainbowColor>();
  for (const meal of meals) {
    for (const color of colorsOfMeal(meal)) found.add(color);
  }
  return found;
}

export function rainbowFilled(meals: readonly RainbowMeal[]): RainbowColor[] {
  const found = rainbowColors(meals);
  return RAINBOW_ORDER.filter((color) => found.has(color));
}

export function rainbowCaption(count: number): string {
  const safe = Math.max(0, Math.min(RAINBOW_ORDER.length, Math.round(count)));
  return `${safe} из 5 цветов на этой неделе`;
}
