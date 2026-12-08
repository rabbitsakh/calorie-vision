/**
 * Конвейер карточки еды: проза модели → actions → строки карточки → тело сохранения.
 * Им его гоняют и роуты ассистента, и корпус фраз.
 */

import { createHash } from "node:crypto";
import { splitAssistantReply, type AssistantActions } from "@/lib/admin-assistant";
import { alignAssistantMealUnits, mealsPayloadFromActions } from "@/lib/assistant-apply";
import { resolveAssistantDate } from "@/lib/assistant-date";
import { enrichAssistantActionsMealMeta } from "@/lib/assistant-meal-time";
import {
  heuristicRepairPatchWorkoutActions,
  heuristicRepairPortionPatchActions,
  heuristicRepairRepeatWorkoutActions,
  heuristicRepairSlotEditActions,
  heuristicRepairStartWorkoutActions,
  messageLogsNewEatenFood,
  needsWriteRepair,
  parseStructuredMealsDetailed,
  preferMultiDishActions,
  preferSlotEditActions,
  pruneNoopAssistantActions,
  repairAssistantWriteActions,
  salvageNutrientLabelMeals,
} from "@/lib/assistant-repair";
import {
  structuredMealsToAssistantMeals,
  validateStructuredMeals,
} from "@/lib/assistant-meal-schema";
import { stripDiaryPlanThrowaway } from "@/lib/assistant-honesty";
import { enrichUnsetMealNutrition } from "@/lib/assistant-meal-nutrition";
import { reviewTextMealNutrition, type NutritionIssueCode } from "@/lib/nutrition-consistency";
import { enrichQuickMealsFromText, splitQuickPortion, type QuickMeal } from "@/lib/quick-log";
import {
  isPlainWaterDishName,
  mergePlainWater,
  replyFromMealCard,
  stripFluffyOpener,
  stripPlainWaterMentions,
} from "@/lib/assistant-water-meal";

export type AssistantMealParseEvent = {
  jsonDishCount: number;
  proseDishCount: number;
  cardDishCount: number;
  missed: string[];
  unparsedCount: number;
  repairLlmUsed: boolean;
  /** Строгая схема сошлась. Regex после этого не переписывает список блюд. */
  structuredExtractUsed?: boolean;
  shorterThanProse: boolean;
  phraseHash: string;
};

export function hashMealPhrase(text: string): string {
  const normalized = text.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 500);
  return createHash("sha256").update(normalized).digest("hex").slice(0, 16);
}

export function shouldLogAssistantMealParse(event: AssistantMealParseEvent): boolean {
  return (
    event.shorterThanProse ||
    event.missed.length > 0 ||
    event.unparsedCount > 0 ||
    event.repairLlmUsed
  );
}

/** Пустой строгий разбор и санитарная проверка. Без текста пользователя. */
export function logAssistantMealSignal(
  event: "strict-extract-empty" | "nutrition-sanity",
  phraseHash: string,
  codes?: string[],
): void {
  if (process.env.ASSISTANT_MEAL_TELEMETRY === "0") return;
  const payload: { event: string; phraseHash: string; codes?: string[] } = { event, phraseHash };
  if (codes && codes.length) payload.codes = codes;
  console.info("[assistant-meal]", JSON.stringify(payload));
}

function mealPortionGrams(meal: QuickMeal): number | undefined {
  if (typeof meal.grams === "number" && meal.grams > 0) return meal.grams;
  const named = splitQuickPortion(meal.name);
  return named.grams != null && named.grams > 0 ? named.grams : undefined;
}

/** Правка «100 г вместо порции» и этанола. Остальное — предупреждение на карточке. */
export function applyTextMealSanity(meals: QuickMeal[]): {
  meals: QuickMeal[];
  codes: NutritionIssueCode[];
} {
  const seen = new Set<NutritionIssueCode>();
  const next = meals.map((meal) => {
    const review = reviewTextMealNutrition({
      name: meal.name,
      kcal: meal.kcal,
      protein: meal.protein,
      fat: meal.fat,
      carbs: meal.carbs,
      grams: mealPortionGrams(meal),
      unit: meal.unit,
    });
    for (const code of review.codes) seen.add(code);
    if (review.codes.length === 0) return meal;
    const fixNumbers =
      review.codes.includes("per100-basis") || review.codes.includes("alcohol-gap");
    const patched = fixNumbers
      ? {
          ...meal,
          ...(review.kcal != null ? { kcal: review.kcal } : {}),
          ...(review.protein != null ? { protein: review.protein } : {}),
          ...(review.fat != null ? { fat: review.fat } : {}),
          ...(review.carbs != null ? { carbs: review.carbs } : {}),
        }
      : meal;
    if (!review.warning) {
      if (!fixNumbers) return meal;
      const { nutritionWarning: _drop, ...rest } = patched;
      return rest;
    }
    return { ...patched, nutritionWarning: review.warning };
  });
  return { meals: next, codes: [...seen] };
}

/** stdout JSON. ASSISTANT_MEAL_TELEMETRY=0 выключает. Фраза пользователя в лог не пишется. */
export function logAssistantMealParse(event: AssistantMealParseEvent): void {
  if (process.env.ASSISTANT_MEAL_TELEMETRY === "0") return;
  if (!shouldLogAssistantMealParse(event)) return;
  const payload = {
    ...event,
    missed: event.missed.slice(0, 8).map((name) => name.slice(0, 80)),
  };
  console.info("[assistant-meal]", JSON.stringify(payload));
}

function withoutWaterDishes(meals: { name: string }[], missed: string[]): { total: number; missed: string[] } {
  const food = meals.filter((meal) => !isPlainWaterDishName(meal.name));
  const stillMissed = missed.filter((name) => !isPlainWaterDishName(name));
  return { total: food.length + stillMissed.length, missed: stillMissed };
}

function proseDishCensus(
  reply: string,
  userMessage: string,
): { total: number; missed: string[] } {
  const fromReply = parseStructuredMealsDetailed(stripPlainWaterMentions(reply));
  const fromUser = parseStructuredMealsDetailed(stripPlainWaterMentions(userMessage));
  const replyCount = withoutWaterDishes(fromReply.meals, fromReply.missed);
  const userCount = withoutWaterDishes(fromUser.meals, fromUser.missed);
  if (userCount.total > replyCount.total) return userCount;
  return replyCount;
}

function turnAsksForMeals(
  userMessage: string,
  reply: string,
  actions: AssistantActions | null,
): boolean {
  if (actions?.meals?.length) return true;
  if (needsWriteRepair(userMessage, actions, reply)) return true;
  return parseStructuredMealsDetailed(reply).meals.length > 0;
}

export async function resolveAssistantTurnActions(opts: {
  rawReply: string;
  userMessage: string;
  today: string;
  date: string;
  previewPending?: boolean;
  allowRepairLlm?: boolean;
  onBeforeRepair?: () => void;
  completeRepairChat?: (
    messages: Array<{ role: string; content: string }>,
    temperature?: number,
  ) => Promise<string>;
  /**
   * Строгое извлечение блюд. Роуты передают GigaChat.
   * Тесты корпуса его не передают — остаётся прежний regex-запас.
   */
  extractMeals?: (input: { userMessage: string; assistantReply: string }) => Promise<unknown>;
}): Promise<{
  reply: string;
  actions: AssistantActions | null;
  parse: AssistantMealParseEvent;
}> {
  const split = splitAssistantReply(opts.rawReply.trim());
  let reply = split.reply;
  let actions = split.actions;
  const jsonDishCount = split.actions?.meals?.length ?? 0;
  let repairLlmUsed = false;
  let structuredExtractUsed = false;

  if (opts.previewPending && actions?.meals?.length) {
    const { meals: _drop, ...rest } = actions;
    actions = rest;
  }

  const nonMealHeuristic =
    !opts.previewPending &&
    (heuristicRepairSlotEditActions(opts.userMessage) ||
      heuristicRepairPortionPatchActions(opts.userMessage) ||
      heuristicRepairStartWorkoutActions(opts.userMessage) ||
      heuristicRepairRepeatWorkoutActions(opts.userMessage) ||
      heuristicRepairPatchWorkoutActions(opts.userMessage));

  if (
    !opts.previewPending &&
    !nonMealHeuristic &&
    opts.extractMeals &&
    turnAsksForMeals(opts.userMessage, reply, actions)
  ) {
    try {
      opts.onBeforeRepair?.();
      const raw = await opts.extractMeals({
        userMessage: opts.userMessage,
        assistantReply: reply,
      });
      const parsed = validateStructuredMeals(raw);
      if (parsed.ok && parsed.meals.length > 0) {
        structuredExtractUsed = true;
        actions = {
          ...(actions ?? {}),
          apply: true,
          meals: structuredMealsToAssistantMeals(parsed.meals),
        };
      } else if (parsed.ok && parsed.meals.length === 0) {
        logAssistantMealSignal("strict-extract-empty", hashMealPhrase(opts.userMessage));
      }
    } catch (error) {
      console.error("assistant structured extract", error);
    }
  }

  const loggingNewFood = messageLogsNewEatenFood(opts.userMessage);
  // Патч слота на фразе «выпил 70г … в 10:30» не считается готовой записью: продукт ещё надо собрать.
  if (
    !structuredExtractUsed &&
    !opts.previewPending &&
    (needsWriteRepair(opts.userMessage, actions, reply) ||
      (loggingNewFood && !actions?.meals?.length))
  ) {
    opts.onBeforeRepair?.();
    const repaired = await repairAssistantWriteActions({
      userMessage: opts.userMessage,
      assistantReply: reply,
      today: opts.today,
      date: opts.date,
      allowRepairLlm: opts.allowRepairLlm !== false,
      onRepairLlm: () => {
        repairLlmUsed = true;
      },
      completeRepairChat: opts.completeRepairChat,
    });
    if (repaired) actions = repaired;
  }

  const repairFromLlm = actions?.repairVia === "llm";
  if (!structuredExtractUsed && !opts.previewPending && !repairFromLlm) {
    actions = preferMultiDishActions(opts.userMessage, reply, actions);
  }
  if (!opts.previewPending) {
    actions = preferSlotEditActions(opts.userMessage, actions);
    if (!structuredExtractUsed) {
      actions = salvageNutrientLabelMeals(actions, opts.userMessage, reply);
    }
  }
  if (actions?.repairVia) {
    const { repairVia: _via, ...rest } = actions;
    actions = rest;
  }

  if (
    !opts.previewPending &&
    (actions?.meals?.length || actions?.patchMeals?.length || actions?.deleteMeals?.length)
  ) {
    actions = enrichAssistantActionsMealMeta(actions, opts.userMessage);
  }

  if (!opts.previewPending) {
    actions = pruneNoopAssistantActions(actions);
  }

  if (!opts.previewPending && actions?.meals?.length) {
    const enriched = enrichUnsetMealNutrition(
      actions.meals,
      `${opts.userMessage}\n${reply}`,
      opts.userMessage,
    );
    const sanity = applyTextMealSanity(enriched);
    if (sanity.codes.length) {
      logAssistantMealSignal("nutrition-sanity", hashMealPhrase(opts.userMessage), sanity.codes);
    }
    actions = { ...actions, meals: alignAssistantMealUnits(sanity.meals, opts.userMessage) };
  }

  if (!opts.previewPending) {
    actions = mergePlainWater(actions, opts.userMessage);
  }

  if (actions?.meals?.length) {
    reply = stripDiaryPlanThrowaway(reply);
  }

  if (actions?.targetDate) {
    const pinned = resolveAssistantDate(actions.targetDate, opts.today);
    if (pinned) actions = { ...actions, targetDate: pinned };
  }

  const prose = proseDishCensus(reply, opts.userMessage);
  const cardDishCount = actions?.meals?.length ?? 0;
  const unparsedCount = actions?.meals?.filter((meal) => meal.unparsed).length ?? 0;
  const parse: AssistantMealParseEvent = {
    jsonDishCount,
    proseDishCount: prose.total,
    cardDishCount,
    missed: prose.missed,
    unparsedCount,
    repairLlmUsed,
    structuredExtractUsed,
    shorterThanProse: prose.total >= 2 && cardDishCount < prose.total,
    phraseHash: hashMealPhrase(opts.userMessage),
  };
  if (actions && parse.shorterThanProse) {
    actions = {
      ...actions,
      mealGap: { prose: parse.proseDishCount, card: parse.cardDishCount },
    };
  }
  const spoken = replyFromMealCard(actions);
  reply = spoken ?? stripFluffyOpener(reply);
  logAssistantMealParse(parse);
  return { reply, actions, parse };
}

/** Серверные actions → строки карточки → то, что уйдёт в MealEntry. */
export async function runAssistantMealFixture(opts: {
  rawReply: string;
  userMessage: string;
  today?: string;
  date?: string;
  allowRepairLlm?: boolean;
  completeRepairChat?: (
    messages: Array<{ role: string; content: string }>,
    temperature?: number,
  ) => Promise<string>;
  extractMeals?: (input: { userMessage: string; assistantReply: string }) => Promise<unknown>;
}): Promise<{
  reply: string;
  actions: AssistantActions | null;
  card: QuickMeal[];
  payload: ReturnType<typeof mealsPayloadFromActions>;
  parse: AssistantMealParseEvent;
}> {
  const today = opts.today ?? "2026-11-04";
  const date = opts.date ?? today;
  const resolved = await resolveAssistantTurnActions({
    rawReply: opts.rawReply,
    userMessage: opts.userMessage,
    today,
    date,
    allowRepairLlm: opts.allowRepairLlm ?? false,
    completeRepairChat: opts.completeRepairChat,
    extractMeals: opts.extractMeals,
  });
  const card = enrichQuickMealsFromText(
    resolved.actions?.meals ?? [],
    resolved.actions?.summary ?? "",
  );
  const payload = mealsPayloadFromActions({ ...(resolved.actions ?? {}), meals: card }, date);
  return { ...resolved, card, payload };
}
