/**
 * Тарелка-баланс без ИИ: корни в названии и БЖУ.
 * Низкая уверенность — тарелку не рисуем, лучше пусто, чем неверный сектор.
 */

export type PlateItem = {
  name: string;
  calories?: number | null;
  protein?: number | null;
  fat?: number | null;
  carbs?: number | null;
  fiber?: number | null;
  grams?: number | null;
};

export type PlateInput = PlateItem & {
  items?: PlateItem[];
};

export type PlateHint = "больше овощей" | "больше белка";

export type PlateBalance = {
  vegetables: number;
  protein: number;
  side: number;
  confidence: "high" | "low";
  hint: PlateHint | null;
};

const VEG = [
  "салат", "огурец", "помидор", "томат", "яблок", "банан", "морков", "капуст",
  "брокколи", "кабач", "цукини", "шпинат", "киви", "ягод", "клубник", "черник",
  "виноград", "апельсин", "мандарин", "груш", "слив", "персик", "абрикос",
  "тыкв", "свекл", "баклажан", "редис", "зелень", "укроп", "петруш", "кинз",
  "авокадо", "гранат", "манго", "ананас", "арбуз", "дыня", "вишн", "черешн",
  "малин", "смородин", "клюкв", "хурм", "лимон", "горошек", "руккол", "базилик",
  "сельдер",   "гриб", "оливк", "маслин", "кукуруз",
];

const PROTEIN = [
  "куриц", "индейк", "говядин", "говяж", "свинин", "рыба", "лосос", "тунец",
  "треск", "скумбр", "минтай", "семг", "форел", "кревет", "яйц", "омлет",
  "творог", "сыр", "фарш", "котлет", "тефтел", "бекон", "ветчин", "колбас",
  "сосиск", "кальмар", "миди", "тофу", "чечевиц", "нут", "горох", "йогурт",
  "печень",
];

const SIDE = [
  "рис", "греч", "овсян", "макарон", "паста", "спагет", "лапш", "хлеб",
  "батон", "булк", "картоф", "картош", "пюре", "киноа", "перлов", "пшен",
  "булгур", "кускус", "лаваш", "багет", "тост", "крупа", "каша",
];

const SWEET = [
  "торт", "пирожн", "печенье", "шоколад", "конфет", "морожен", "чизкейк",
  "эклер", "пончик", "вафл", "зефир", "мармелад", "круассан", "пряник",
  "чипс", "десерт", "кекс", "брауни", "тирамису", "пирог",
];

const OIL = ["масло", "майонез", "сметан", "соус", "кетчуп"];

export function normalizeFoodName(value: string): string {
  return value.trim().toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ");
}

function hasRoot(name: string, roots: readonly string[]): boolean {
  return roots.some((root) => name.includes(root));
}

const DRINK_ROOTS = [
  "кофе", "эспрессо", "капучино", "латте", "американо", "чай", "вода", "сок",
  "какао", "компот", "морс", "лимонад", "кола", "квас", "молоко", "ряженк",
  "айран", "смузи", "пиво", "вино", "кефир",
];

const DRINK_MEAL_WORDS = [
  "салат", "суп", "каша", "борщ", "винегрет", "оливье", "греч", "рис", "куриц",
  "омлет", "творог", "овсян", "макарон", "котлет", "пюре", "хлеб",
];

/** Напиток без еды рядом. «Кофе с творогом» остаётся едой. */
function isDrinkMeal(name: string): boolean {
  if (!hasRoot(name, DRINK_ROOTS)) return false;
  if (hasRoot(name, ["борщ", "винегрет", "оливье"])) return false;
  const words = name.split(/[^a-zа-я0-9]+/i).filter((word) => word.length > 0 && !["и", "с", "в", "на"].includes(word));
  const foodWords = words.filter((word) => !DRINK_ROOTS.some((root) => word.includes(root)));
  if (foodWords.length === 0) return true;
  return !foodWords.some((word) => DRINK_MEAL_WORDS.some((root) => word.includes(root)));
}

function hasProtein(name: string): boolean {
  if (name.includes("печенье")) return hasRoot(name.replaceAll("печенье", " "), PROTEIN);
  return hasRoot(name, PROTEIN);
}

function roundShare(value: number): number {
  return Math.round(value * 100) / 100;
}

type Weights = { vegetables: number; protein: number; side: number; ignored: boolean };

function macroWeights(item: PlateItem): Weights {
  const protein = item.protein ?? 0;
  const carbs = item.carbs ?? 0;
  const fiber = item.fiber ?? 0;
  const weights: Weights = { vegetables: 0, protein: 0, side: 0, ignored: false };
  if (protein >= 15 && carbs <= 12 && fiber < 5) weights.protein += 2;
  if (fiber >= 3 && protein < 10) weights.vegetables += 2;
  if (carbs >= 25 && protein < 12 && fiber < 2) weights.side += 2;
  return weights;
}

function itemWeights(item: PlateItem): Weights {
  const name = normalizeFoodName(item.name);
  if (!name || isDrinkMeal(name)) return { vegetables: 0, protein: 0, side: 0, ignored: true };
  if (hasRoot(name, SWEET) && !hasProtein(name) && !hasRoot(name, SIDE)) {
    return { vegetables: 0, protein: 0, side: 0, ignored: true };
  }
  const weights: Weights = { vegetables: 0, protein: 0, side: 0, ignored: false };
  if (hasRoot(name, VEG)) weights.vegetables += 1;
  if (hasProtein(name)) weights.protein += 1;
  if (hasRoot(name, SIDE)) weights.side += 1;
  const named = weights.vegetables + weights.protein + weights.side > 0;
  if (!named && hasRoot(name, OIL)) return { vegetables: 0, protein: 0, side: 0, ignored: true };
  if (!named) {
    const fromMacros = macroWeights(item);
    weights.vegetables += fromMacros.vegetables;
    weights.protein += fromMacros.protein;
    weights.side += fromMacros.side;
  }
  const mass = item.grams != null && item.grams > 0 ? item.grams : 1;
  return {
    vegetables: weights.vegetables * mass,
    protein: weights.protein * mass,
    side: weights.side * mass,
    ignored: weights.vegetables + weights.protein + weights.side === 0,
  };
}

function hintFor(vegetables: number, protein: number, side: number): PlateHint | null {
  if (vegetables < 0.2 && protein + side >= 0.5) return "больше овощей";
  if (protein < 0.15 && vegetables + side >= 0.5) return "больше белка";
  return null;
}

export function plateBalance(input: PlateInput): PlateBalance {
  const empty: PlateBalance = {
    vegetables: 0,
    protein: 0,
    side: 0,
    confidence: "low",
    hint: null,
  };
  const items = input.items && input.items.length > 0 ? input.items : [input];
  let vegetables = 0;
  let protein = 0;
  let side = 0;
  let known = 0;
  for (const item of items) {
    const weights = itemWeights(item);
    if (weights.ignored && weights.vegetables + weights.protein + weights.side === 0) continue;
    vegetables += weights.vegetables;
    protein += weights.protein;
    side += weights.side;
    if (weights.vegetables + weights.protein + weights.side > 0) known += 1;
  }
  const total = vegetables + protein + side;
  if (total <= 0 || known === 0) return empty;
  const shares = {
    vegetables: roundShare(vegetables / total),
    protein: roundShare(protein / total),
    side: roundShare(side / total),
  };
  const drift = roundShare(1 - (shares.vegetables + shares.protein + shares.side));
  if (drift !== 0) {
    if (shares.vegetables >= shares.protein && shares.vegetables >= shares.side) {
      shares.vegetables = roundShare(shares.vegetables + drift);
    } else if (shares.protein >= shares.side) {
      shares.protein = roundShare(shares.protein + drift);
    } else {
      shares.side = roundShare(shares.side + drift);
    }
  }
  return {
    ...shares,
    confidence: "high",
    hint: hintFor(shares.vegetables, shares.protein, shares.side),
  };
}

export function plateIsVisible(balance: PlateBalance): boolean {
  return balance.confidence === "high";
}
