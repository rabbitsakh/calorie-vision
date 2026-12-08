/**
 * Обычная вода в том же сообщении, что и еда.
 * Пиво, сок и кофе остаются блюдами. Вода уходит в waterMl, не в тарелку.
 */

import type { AssistantActions } from "@/lib/admin-assistant";
import { formatWaterLiters } from "@/lib/water-display";

const END = String.raw`(?=$|\s|[^\p{L}\p{N}])`;
const AMOUNT = String.raw`(\d+(?:[.,]\d+)?)`;
const UNIT = String.raw`(мл|литр(?:а|ов|ы)?|л)`;
const WATER = String.raw`вод(?:а|ы|у|е|ой)?`;

const WATER_THEN_AMOUNT = new RegExp(String.raw`${AMOUNT}\s*${UNIT}\s+${WATER}${END}`, "giu");
const AMOUNT_THEN_WATER = new RegExp(String.raw`${WATER}\s+${AMOUNT}\s*${UNIT}${END}`, "giu");
const HALF_LITER = new RegExp(String.raw`пол[\s-]*литр\S*\s+${WATER}${END}`, "giu");

function volumeToMl(amount: string, unit: string): number | null {
  const n = Number(amount.replace(",", "."));
  if (!Number.isFinite(n) || n <= 0) return null;
  if (/^мл/i.test(unit)) {
    if (n > 20000) return null;
    return Math.round(n);
  }
  if (n > 20) return null;
  return Math.round(n * 1000);
}

/** Миллилитры обычной воды из фразы. «4,5 литра пива» сюда не попадает. */
export function plainWaterMlFromText(text: string): number | null {
  const src = text.toLowerCase().replace(/ё/g, "е");
  let total = 0;
  let found = false;
  const take = (amount: string, unit: string) => {
    const ml = volumeToMl(amount, unit);
    if (ml == null || ml <= 0) return;
    total += ml;
    found = true;
  };
  for (const match of src.matchAll(WATER_THEN_AMOUNT)) {
    if (match[1] && match[2]) take(match[1], match[2]);
  }
  const withoutFirst = src.replace(WATER_THEN_AMOUNT, " ");
  for (const match of withoutFirst.matchAll(AMOUNT_THEN_WATER)) {
    if (match[1] && match[2]) take(match[1], match[2]);
  }
  if (new RegExp(HALF_LITER.source, "iu").test(src)) {
    total += 500;
    found = true;
  }
  if (!found) return null;
  return Math.min(20000, total);
}

/** Вырезает упоминания обычной воды, чтобы они не считались третьим блюдом. */
export function stripPlainWaterMentions(text: string): string {
  return text
    .replace(WATER_THEN_AMOUNT, " ")
    .replace(AMOUNT_THEN_WATER, " ")
    .replace(HALF_LITER, " ")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function isPlainWaterDishName(name: string): boolean {
  const stripped = name
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[().,«»]/g, " ")
    .replace(/\d+(?:[.,]\d+)?/g, " ")
    .replace(/(?:^|\s)(?:мл|грамм(?:а|ов)?|гр|г|шт|литр(?:а|ов|ы)?|л)(?=$|\s)/giu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:питьевая|минеральная|простая|газированная|негазированная|обычная)\s+/, "");
  return stripped === "вода" || stripped === "воды" || stripped === "воду" || stripped === "воде" || stripped === "водой";
}

function mealVolumeMl(meal: { name: string; grams?: number; unit?: string }): number | null {
  if (typeof meal.grams === "number" && meal.grams > 0) {
    return meal.unit === "мл" || /мл|л\b|литр/i.test(meal.name) ? Math.round(meal.grams) : null;
  }
  return plainWaterMlFromText(meal.name);
}

/** Добавляет waterMl и убирает «воду» из списка блюд. */
export function mergePlainWater(
  actions: AssistantActions | null,
  userMessage: string,
): AssistantActions | null {
  const fromUser = plainWaterMlFromText(userMessage);
  const meals = actions?.meals ?? [];
  let fromMeal: number | null = null;
  const kept = meals.filter((meal) => {
    if (!isPlainWaterDishName(meal.name)) return true;
    fromMeal = mealVolumeMl(meal) ?? fromMeal;
    return false;
  });
  const waterMl = fromUser ?? (typeof actions?.waterMl === "number" && actions.waterMl > 0 ? actions.waterMl : null) ?? fromMeal;
  if (waterMl == null) {
    if (kept.length === meals.length) return actions;
    if (!actions) return null;
    return { ...actions, meals: kept.length ? kept : undefined };
  }
  return {
    ...(actions ?? {}),
    apply: true,
    waterMl,
    ...(kept.length ? { meals: kept } : { meals: undefined }),
  };
}

function macroBit(label: string, value: number | null | undefined): string | null {
  if (value == null || !Number.isFinite(value)) return null;
  const rounded = Math.round(value * 10) / 10;
  const text = Number.isInteger(rounded) ? String(rounded) : String(rounded).replace(".", ",");
  return `${label} ${text}`;
}

/**
 * Текст ответа из тех же чисел, что карточка.
 * Модельные «210 ккал» не расходятся с карточкой после справочника.
 */
export function replyFromMealCard(actions: AssistantActions | null): string | null {
  if (!actions?.meals?.length) return null;
  const lines: string[] = [];
  for (const meal of actions.meals) {
    if (isPlainWaterDishName(meal.name)) continue;
    const name = meal.name.trim() || "Блюдо";
    const kcal =
      meal.kcal != null && Number.isFinite(meal.kcal) ? `${Math.round(meal.kcal)} ккал` : "ккал не указаны";
    const macros = [macroBit("Б", meal.protein), macroBit("Ж", meal.fat), macroBit("У", meal.carbs)].filter(
      (part): part is string => Boolean(part),
    );
    lines.push(macros.length ? `${name} — ${kcal}, ${macros.join(" ")}` : `${name} — ${kcal}`);
  }
  if (typeof actions.waterMl === "number" && actions.waterMl > 0) {
    lines.push(`Вода — ${formatWaterLiters(actions.waterMl)} л`);
  }
  return lines.length ? lines.join("\n") : null;
}

const FLUFFY_OPENER =
  /^(?:разнообразие впечатляет|звучит (?:вкусно|отлично|здорово|интересно)|отличн(?:ый|ая) выбор|какой разнообразн\S*|впечатляет)\s*[:.!—–-]?\s*/iu;

export function stripFluffyOpener(reply: string): string {
  return reply.replace(FLUFFY_OPENER, "").trim();
}
