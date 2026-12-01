import { dateRangeEnding } from "@/lib/dates";

/** Доля дня, выше которой дуга кольца становится цветом серии. */
export const DAY_RING_OVER_RATIO = 1.03;

export type DayCalorie = {
  date: string;
  calories: number;
};

/** Последние `count` дней, заканчивая выбранной датой. */
export function trailingDayKeys(endDate: string, count = 7): string[] {
  return dateRangeEnding(endDate, count);
}

/**
 * Доля калорий от цели. Нет цели или пустой день — 0, кольцо без дуги.
 * Значение может быть больше 1: цвет решает dayRingTone, длина дуги обрезается отдельно.
 */
export function calorieShareRatio(
  calories: number,
  target: number | null | undefined,
): number {
  if (target == null || !(target > 0) || !(calories > 0)) return 0;
  return calories / target;
}

export type DayRingTone = "empty" | "met" | "over";

/** ≤ 103% цели — акцент, больше — цвет серии. Пустой день без дуги. */
export function dayRingTone(ratio: number): DayRingTone {
  if (!(ratio > 0)) return "empty";
  if (ratio <= DAY_RING_OVER_RATIO) return "met";
  return "over";
}

/** Длина дуги в тех же единицах, что и длина окружности. Выше 100% кольцо полное. */
export function dayRingDash(ratio: number, circumference: number): number {
  if (!(ratio > 0) || !(circumference > 0)) return 0;
  return circumference * Math.min(1, ratio);
}

export function dayRingStroke(tone: DayRingTone): string {
  if (tone === "over") return "var(--accent-streak)";
  if (tone === "met") return "var(--accent)";
  return "transparent";
}

export type DayRemainder = {
  kind: "left" | "over";
  kcal: number;
};

/** «Осталось» или «сверх» — целые ккал, без второй формулы цели. */
export function dayKcalRemainder(actual: number, target: number): DayRemainder {
  const delta = Math.round(target) - Math.round(actual);
  if (delta >= 0) return { kind: "left", kcal: delta };
  return { kind: "over", kcal: -delta };
}

export type MacroSegment = {
  key: "protein" | "fat" | "carbs";
  letter: "Б" | "Ж" | "У";
  grams: number;
  /** Доля ширины полосы, 0…1. Сумма трёх равна 1, если есть хоть один грамм. */
  share: number;
};

/** Полоса БЖУ — доли граммов, не калорий. Пустые макросы дают нулевую полосу. */
export function macroBarSegments(protein: number, fat: number, carbs: number): MacroSegment[] {
  const rows: Array<Omit<MacroSegment, "share"> & { raw: number }> = [
    { key: "protein", letter: "Б", grams: Math.max(0, Math.round(protein)), raw: Math.max(0, protein) },
    { key: "fat", letter: "Ж", grams: Math.max(0, Math.round(fat)), raw: Math.max(0, fat) },
    { key: "carbs", letter: "У", grams: Math.max(0, Math.round(carbs)), raw: Math.max(0, carbs) },
  ];
  const sum = rows.reduce((total, row) => total + row.raw, 0);
  return rows.map((row) => ({
    key: row.key,
    letter: row.letter,
    grams: row.grams,
    share: sum > 0 ? row.raw / sum : 0,
  }));
}

const PHOTO_SOURCES = new Set(["gigachat", "gigachat-plate", "label"]);
const BARCODE_SOURCES = new Set([
  "gigachat-barcode",
  "openfoodfacts-barcode",
  "ru-sku-cache",
  "barcode-user",
]);
const TEXT_SOURCES = new Set([
  "gigachat-lookup",
  "openfoodfacts-search",
  "ru-name-sku",
  "custom-food",
  "off-staple-average",
  "ru-nutrition-table",
]);

export type DiarySourceChip = "по фото" | "штрихкод" | "текстом";

/**
 * Короткая метка источника записи.
 * Неизвестное или пустое поле — null, метку не показываем.
 */
export function diarySourceChip(source: string | null | undefined): DiarySourceChip | null {
  const key = source?.trim();
  if (!key) return null;
  if (PHOTO_SOURCES.has(key)) return "по фото";
  if (BARCODE_SOURCES.has(key)) return "штрихкод";
  if (TEXT_SOURCES.has(key)) return "текстом";
  return null;
}

/** Калории по датам из уже загруженных недель ration-day. */
export function caloriesByDate(weeks: Array<DayCalorie[] | null | undefined>): Map<string, number> {
  const map = new Map<string, number>();
  for (const week of weeks) {
    if (!week) continue;
    for (const day of week) map.set(day.date, day.calories);
  }
  return map;
}
