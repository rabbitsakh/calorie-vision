"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { triggerHaptic } from "@/lib/haptics";
import { announce, saveErrorMessage, savedFoodMessage } from "@/lib/live-announce";
import { formatMacro, nutritionBaseline, scaleNutritionByPortion, type NutritionValues } from "@/lib/nutrition";
import { MEAL_TYPE_LABELS, type MealType, type RecognitionResponse } from "@/types";
import { ConfirmDishRow } from "@/components/ConfirmDishRow";
import { HungerScale } from "@/components/HungerScale";
import { dateKeyAndTimeToIso, toTimeInputValue } from "@/lib/dates";
import { getImageUrl, withBasePath } from "@/lib/paths";
import { RECOGNITION_SOURCE_LABELS } from "@/lib/food-types";
import { decodeHtmlEntities } from "@/lib/html-text";
import { caloriesFromField, photoConfirmCaloriesError } from "@/lib/known-calories";
import {
  draftFromRecognition,
  draftsFromRecognition,
  mergeDishesFromRecognition,
} from "@/lib/confirm-dish-merge";
import {
  applyUiToDishes,
  DEFAULT_LOW_CONFIDENCE,
  dishFormDisabled,
  dishLookupDisabled,
  dishNeedsReview,
  parseOptionalNumber,
  resolveInitialMealType,
  serializeDishUi,
  type DishDraft,
} from "@/lib/confirm-card-draft";
import { resolveConfirmHeroSrc } from "@/lib/confirm-hero";
import {
  formatConfidencePercent,
  getConfidenceTone,
  type PhotoContextChip,
} from "@/lib/recognition-confidence-ui";
import {
  applyAlternativeToPortion,
  applyFoodLookupToPortion,
  nutritionBaselineFromRecognition,
  recognitionNeedsPortionRescale,
  resolvePer100gForScaling,
  scaleRecognitionToPortion,
  scaleRecognitionToDisplayPortion,
} from "@/lib/recognition-nutrition";
import { humanizeClientFetchError, readApiJson } from "@/lib/read-api-json";
import {
  trackFirstMealSaveGoal,
  trackMealSavedGoal,
  trackFirstConfirmSaveGoal,
  trackConfirmSaveAsIsGoal,
} from "@/lib/metrika-funnel";
import {
  canSaveAsIs,
  confirmReviewPrimaryCta,
  confirmSaveButtonLabel,
  confirmSkimTrustLine,
  saveAsIsHint,
  worstReviewDishIndex,
} from "@/lib/confirm-review-cta";
import {
  clearPendingConfirmDraft,
  upsertPendingConfirmDraft,
  type PendingConfirmUi,
} from "@/lib/meal-draft-queue";
import {
  foodConfirmEnergyWarning,
  foodConfirmFromRecognition,
  per100FromLookup,
  portionAfterProductLookup,
  prepareFoodConfirmSave,
  type FoodConfirmSlot,
} from "@/lib/food-confirm";
import { postConfirmedMeals } from "@/lib/food-confirm-save";
import { DishFields } from "@/components/ConfirmDishFields";
import { useCalmPrefs } from "@/components/use-calm-prefs";
import { ConfirmTrustSkim } from "@/components/ConfirmTrustSkim";
import { ConfirmStickyActions } from "@/components/ConfirmStickyActions";
import { ConfirmDetailsFold } from "@/components/ConfirmDetailsFold";
import { isLikelyIos } from "@/lib/push-client";
import {
  allergenLabel,
  matchAllergensInText,
  parseAllergensJson,
  type AllergenId,
} from "@/lib/allergens";
import { wasRecognitionCorrected } from "@/lib/confirm-correction";
import { shouldAutoSaveConfident } from "@/lib/auto-save-confident";
import { writeStoredAutoSaveConfident } from "@/lib/ui-prefs";

type NutritionFields = {
  dishName: string;
  calories: number;
  protein?: number;
  fat?: number;
  carbs?: number;
  fiber?: number;
  sugar?: number;
  portionGrams?: number;
  source?: string;
};

export type FoodConfirmSheetProps = {
  result: RecognitionResponse;
  selectedDate: string;
  timezone?: string | null;
  /** Prefill from push deep link (`?meal=BREAKFAST`). */
  initialMealType?: string;
  /** Restored confirm edits from pending-confirm draft (1.11.1). */
  initialUi?: PendingConfirmUi | null;
  onCancel: () => void;
  onSaved: (meta?: {
    rememberedCorrection?: boolean;
    savedCount?: number;
    totalCalories?: number;
    softSave?: boolean;
    auto?: boolean;
    mealIds?: string[];
  }) => void;
  /** Fired when a save was queued offline after a network/API failure (#40). */
  onSaveQueued?: () => void;
  /** Low-confidence re-pass: parent sets photo context and opens camera. */
  onRerunWithContext?: (context: PhotoContextChip) => void;
  /** Поиск и замена продукта. По умолчанию включены. */
  lookup?: boolean;
  /** Предупреждение об аллергенах и подтверждение. По умолчанию включено. */
  allergens?: boolean;
  /** Черновик правок на устройстве. По умолчанию включён. */
  draft?: boolean;
  /** Пустая порция показывает ккал на 100 г и не подставляет 100 г. По умолчанию включено. */
  per100?: boolean;
  /** Сохранять сразу при высокой уверенности. По умолчанию выключено. */
  autoSaveConfident?: boolean;
  onAutoSaveConfidentChange?: (enabled: boolean) => void;
  /** «Поправить» — не сохранять повторно, пока открыт лист. */
  suspendAutoSave?: boolean;
  /** После правки удалить ранее сохранённые id. */
  supersedeIds?: string[];
};

export function FoodConfirmSheet({
  result,
  selectedDate,
  timezone,
  initialMealType = "",
  initialUi = null,
  onCancel,
  onSaved,
  onSaveQueued,
  onRerunWithContext,
  lookup = true,
  allergens = true,
  draft = true,
  per100 = true,
  autoSaveConfident = false,
  onAutoSaveConfidentChange,
  suspendAutoSave = false,
  supersedeIds,
}: FoodConfirmSheetProps) {
  const { recognition, imagePath: initialImagePath, previewUrl, enriching = false } = result;
  const { hideNumbers } = useCalmPrefs();
  const [showCalories, setShowCalories] = useState(false);
  const hideCalories = hideNumbers && !showCalories;
  const [dishes, setDishes] = useState<DishDraft[]>(() =>
    applyUiToDishes(draftsFromRecognition(recognition), initialUi),
  );
  const [imagePath, setImagePath] = useState(initialImagePath);
  const [mealType, setMealType] = useState<string>(() =>
    resolveInitialMealType(initialMealType, initialUi),
  );
  const [eatenTime, setEatenTime] = useState(
    () => initialUi?.eatenTime || toTimeInputValue(new Date(), timezone),
  );
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const requestIdsRef = useRef(new Map<string, string>());
  const [searchingId, setSearchingId] = useState<string | null>(null);
  const [lookupMessage, setLookupMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [heroSrc, setHeroSrc] = useState(() => resolveConfirmHeroSrc(initialImagePath, previewUrl));
  const [imageLoaded, setImageLoaded] = useState(false);
  const [activeDish, setActiveDish] = useState(() => {
    if (typeof initialUi?.activeDish === "number") {
      return initialUi.activeDish;
    }
    // Multi-dish: open on the weakest item so «Уточнить» matches what the user sees.
    // Single-dish: start collapsed (QuickLog-style) — tap row for details.
    const initialDishes = applyUiToDishes(draftsFromRecognition(recognition), initialUi);
    if (initialDishes.length > 1) {
      return worstReviewDishIndex(
        initialDishes.map((dish) => {
          const review = dishNeedsReview(dish, DEFAULT_LOW_CONFIDENCE);
          return {
            confidence: dish.original.confidence,
            calories: Number(dish.calories) || 0,
            ...review,
          };
        }),
      );
    }
    return -1;
  });
  const [lowConfidenceThreshold, setLowConfidenceThreshold] = useState(DEFAULT_LOW_CONFIDENCE);
  const [userAllergens, setUserAllergens] = useState<AllergenId[]>([]);
  const [allergenAck, setAllergenAck] = useState(() => Boolean(initialUi?.allergenAck));
  const lookupAbortRef = useRef<AbortController | null>(null);
  const dishesListTouchedRef = useRef(false);
  const heroImgRef = useRef<HTMLImageElement>(null);
  const heroFallbackTriedRef = useRef(false);
  const allergenBlockRef = useRef<HTMLDivElement>(null);
  const skipUiPersistRef = useRef(true);
  /** Once save/cancel starts, never write pending-confirm again (avoids post-save draft ghost). */
  const persistClosedRef = useRef(false);
  const persistTimerRef = useRef<number | null>(null);
  const isIos = typeof navigator !== "undefined" && isLikelyIos();
  const [settingsReady, setSettingsReady] = useState(false);
  const [allergensReady, setAllergensReady] = useState(!allergens);
  const [autoHold, setAutoHold] = useState(autoSaveConfident && !suspendAutoSave);
  const [autoOn, setAutoOn] = useState(autoSaveConfident);
  const [hungerBefore, setHungerBefore] = useState<number | null>(null);
  const [hungerAfter, setHungerAfter] = useState<number | null>(null);
  const autoTriedRef = useRef(false);
  const autoCommitRef = useRef(false);

  useEffect(() => {
    setAutoOn(autoSaveConfident);
  }, [autoSaveConfident]);

  useEffect(() => {
    return () => {
      lookupAbortRef.current?.abort();
      if (previewUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  useEffect(() => {
    void (async () => {
      try {
        const resp = await fetch(withBasePath("/api/recognition/settings"));
        if (!resp.ok) return;
        const data = (await resp.json()) as { lowConfidenceThreshold?: number };
        if (Number.isFinite(data.lowConfidenceThreshold) && data.lowConfidenceThreshold! > 0) {
          setLowConfidenceThreshold(data.lowConfidenceThreshold!);
        }
      } catch {
        // keep env/default fallback
      } finally {
        setSettingsReady(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (!allergens) {
      setAllergensReady(true);
      return;
    }
    setAllergensReady(false);
    void (async () => {
      try {
        const resp = await fetch(withBasePath("/api/account"));
        if (!resp.ok) return;
        const data = (await resp.json()) as { allergens?: unknown };
        setUserAllergens(parseAllergensJson(data.allergens));
      } catch {
        // soft hint only — ignore load failures
      } finally {
        setAllergensReady(true);
      }
    })();
  }, [allergens]);

  useEffect(() => {
    dishesListTouchedRef.current = false;
  }, [initialImagePath, previewUrl]);

  useEffect(() => {
    setDishes((current) =>
      mergeDishesFromRecognition(current, recognition, {
        preserveListLength: dishesListTouchedRef.current,
      }),
    );
  }, [recognition]);

  // Persist confirm edits into pending-confirm so reload / PWA kill keeps them (1.11.1).
  // T2: also flush immediately on pagehide / hidden tab so weak-net kills don't drop keystrokes.
  useEffect(() => {
    if (!draft) return;
    function persistNow() {
      if (persistClosedRef.current || savingRef.current) return;
      const ui: PendingConfirmUi = {
        mealType,
        eatenTime,
        allergenAck,
        activeDish,
        dishes: dishes.map(serializeDishUi),
      };
      upsertPendingConfirmDraft(selectedDate, result, { ui });
    }

    if (skipUiPersistRef.current) {
      skipUiPersistRef.current = false;
      return;
    }
    if (persistClosedRef.current || savingRef.current) return;
    if (persistTimerRef.current != null) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    persistTimerRef.current = window.setTimeout(() => {
      persistTimerRef.current = null;
      persistNow();
    }, 300);

    function onHide() {
      if (persistTimerRef.current != null) {
        window.clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
      }
      persistNow();
    }
    function onVisibility() {
      if (document.visibilityState === "hidden") onHide();
    }
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      if (persistTimerRef.current != null) {
        window.clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
      }
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [allergenAck, activeDish, dishes, draft, eatenTime, mealType, result, selectedDate]);

  function stopPersistingDraft(opts?: { clearDraft?: boolean }) {
    persistClosedRef.current = true;
    if (persistTimerRef.current != null) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    if (opts?.clearDraft) {
      // Clear here (not only in parent) so a late timer / remount cannot resurrect the banner.
      clearPendingConfirmDraft(selectedDate);
    }
  }

  useEffect(() => {
    setImagePath(initialImagePath);
  }, [initialImagePath]);

  useEffect(() => {
    heroFallbackTriedRef.current = false;
    setHeroSrc(resolveConfirmHeroSrc(imagePath, previewUrl));
    setImageLoaded(false);
  }, [imagePath, previewUrl]);

  useEffect(() => {
    const img = heroImgRef.current;
    if (img?.complete && img.naturalWidth > 0) {
      setImageLoaded(true);
    }
  }, [heroSrc]);

  function handleHeroLoad() {
    setImageLoaded(true);
  }

  function handleHeroError() {
    // Always prefer the persisted upload URL when available.
    if (!heroFallbackTriedRef.current && imagePath.trim() && heroSrc !== getImageUrl(imagePath)) {
      heroFallbackTriedRef.current = true;
      setHeroSrc(getImageUrl(imagePath));
      setImageLoaded(false);
      return;
    }
    // On iOS never fall back to blob — it often fails permanently in PWA.
    if (
      !isIos &&
      !heroFallbackTriedRef.current &&
      previewUrl?.startsWith("blob:") &&
      heroSrc !== previewUrl
    ) {
      heroFallbackTriedRef.current = true;
      setHeroSrc(previewUrl);
      setImageLoaded(false);
      return;
    }
    setImageLoaded(true);
  }

  function updateDish(id: string, patch: Partial<DishDraft>) {
    setDishes((current) => current.map((dish) => (dish.id === id ? { ...dish, ...patch } : dish)));
  }

  function captureBaseline(dish: DishDraft, next: Partial<DishDraft>): NutritionValues | null {
    if (resolvePer100gForScaling(dish.original)) {
      const nextCalories =
        next.calories !== undefined ? Number(next.calories) : Number(dish.calories);
      if (
        next.calories === undefined ||
        recognitionNeedsPortionRescale(dish.original, nextCalories)
      ) {
        return nutritionBaselineFromRecognition(dish.original);
      }
    }

    return nutritionBaseline({
      calories: Number(next.calories ?? dish.calories),
      protein: parseOptionalNumber(next.protein ?? dish.protein),
      fat: parseOptionalNumber(next.fat ?? dish.fat),
      carbs: parseOptionalNumber(next.carbs ?? dish.carbs),
      fiber: parseOptionalNumber(next.fiber ?? dish.fiber),
      sugar: parseOptionalNumber(next.sugar ?? dish.sugar),
      portionGrams: Number(next.portionGrams ?? dish.portionGrams),
    });
  }

  function resolvePortionBaseline(dish: DishDraft, nextPortionGrams?: number): NutritionValues | null {
    if (resolvePer100gForScaling(dish.original)) {
      return nutritionBaselineFromRecognition(dish.original);
    }

    if (dish.baseline) {
      return dish.baseline;
    }
    return nutritionBaselineFromRecognition({
      calories: Number(dish.calories) || dish.original.calories,
      protein: parseOptionalNumber(dish.protein) ?? dish.original.protein,
      fat: parseOptionalNumber(dish.fat) ?? dish.original.fat,
      carbs: parseOptionalNumber(dish.carbs) ?? dish.original.carbs,
      fiber: parseOptionalNumber(dish.fiber) ?? dish.original.fiber,
      sugar: parseOptionalNumber(dish.sugar) ?? dish.original.sugar,
      portionGrams:
        nextPortionGrams ??
        (Number(dish.portionGrams) > 0 ? Number(dish.portionGrams) : dish.original.portionGrams),
      per100g: dish.original.per100g,
      photoKind: dish.original.photoKind,
      source: dish.original.source,
    });
  }

  function handlePortionChange(dish: DishDraft, value: string) {
    const grams = Number(value);
    const base =
      resolvePortionBaseline(dish, Number.isFinite(grams) && grams > 0 ? grams : undefined) ??
      dish.baseline;

    let scaled: ReturnType<typeof scaleRecognitionToPortion> | ReturnType<typeof scaleNutritionByPortion> = null;
    if (Number.isFinite(grams) && grams > 0) {
      if (resolvePer100gForScaling(dish.original)) {
        scaled = scaleRecognitionToDisplayPortion(dish.original, grams);
      } else if (base) {
        scaled = scaleNutritionByPortion(base, grams);
      }
    }

    updateDish(dish.id, {
      portionGrams: value,
      baseline: base ?? dish.baseline,
      calories: scaled ? String(scaled.calories) : dish.calories,
      protein: scaled?.protein !== undefined ? formatMacro(scaled.protein) : dish.protein,
      fat: scaled?.fat !== undefined ? formatMacro(scaled.fat) : dish.fat,
      carbs: scaled?.carbs !== undefined ? formatMacro(scaled.carbs) : dish.carbs,
      fiber: scaled?.fiber !== undefined ? formatMacro(scaled.fiber) : dish.fiber,
      sugar: scaled?.sugar !== undefined ? formatMacro(scaled.sugar) : dish.sugar,
    });
  }

  async function handleLookup(dish: DishDraft, nameOverride?: string, signal?: AbortSignal) {
    const query = (nameOverride ?? dish.dishName).trim();
    if (!query) {
      setError("Введите название блюда для поиска");
      return;
    }

    setSearchingId(signal ? "all" : dish.id);
    setError(null);
    setLookupMessage(signal ? "Подбираем БЖУ для всех позиций…" : "Подбираем БЖУ…");

    try {
      const response = await fetch(withBasePath("/api/food/lookup"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dishName: query }),
        signal,
      });

      const data = await readApiJson<{
        recognition?: NutritionFields;
        imagePath?: string;
        error?: string;
      }>(response);

      if (!response.ok) {
        throw new Error(data.error ?? "Не удалось найти блюдо");
      }

      if (!data.recognition) {
        throw new Error("Пустой ответ от сервера");
      }

      const next = data.recognition;
      const chosenPortion = per100
        ? portionAfterProductLookup({
            currentGrams: Number(dish.portionGrams) > 0 ? Number(dish.portionGrams) : null,
            originalGrams:
              dish.original.portionGrams && dish.original.portionGrams > 0
                ? dish.original.portionGrams
                : null,
            lookedGrams: next.portionGrams,
          })
        : Number(dish.portionGrams) > 0
          ? Number(dish.portionGrams)
          : next.portionGrams && next.portionGrams > 0
            ? next.portionGrams
            : Number(dish.original.portionGrams) || 100;

      if (chosenPortion == null) {
        const density = per100FromLookup(next);
        const emptyPatch: Partial<DishDraft> = {
          dishName: decodeHtmlEntities(next.dishName || dish.dishName),
          calories: "",
          protein: "",
          fat: "",
          carbs: "",
          fiber: "",
          sugar: "",
          portionGrams: "",
          baseline: null,
        };
        setDishes((current) =>
          current.map((item) =>
            item.id === dish.id
              ? {
                  ...item,
                  ...emptyPatch,
                  original: {
                    ...item.original,
                    dishName: next.dishName || item.original.dishName,
                    calories: 0,
                    protein: undefined,
                    fat: undefined,
                    carbs: undefined,
                    portionGrams: undefined,
                    per100g: {
                      calories: density.calories,
                      protein: density.protein,
                      fat: density.fat,
                      carbs: density.carbs,
                    },
                    source: next.source ?? item.original.source,
                  },
                }
              : item,
          ),
        );
        const sourceLabel = next.source ? RECOGNITION_SOURCE_LABELS[next.source] : undefined;
        setLookupMessage(
          sourceLabel
            ? `${sourceLabel}. ${density.calories} ккал на 100 г — укажите порцию`
            : `${density.calories} ккал на 100 г — укажите порцию`,
        );
        return;
      }

      const merged = applyFoodLookupToPortion(dish.original, next, chosenPortion);

      const patch: Partial<DishDraft> = {
        dishName: decodeHtmlEntities(merged.dishName),
        calories: String(merged.calories),
        protein: merged.protein !== undefined ? formatMacro(merged.protein) : "",
        fat: merged.fat !== undefined ? formatMacro(merged.fat) : "",
        carbs: merged.carbs !== undefined ? formatMacro(merged.carbs) : "",
        fiber: merged.fiber !== undefined ? formatMacro(merged.fiber) : "",
        sugar: merged.sugar !== undefined ? formatMacro(merged.sugar) : "",
        portionGrams: String(merged.portionGrams),
        baseline: nutritionBaselineFromRecognition({
          ...dish.original,
          ...merged,
          photoKind: dish.original.photoKind,
          source: next.source ?? dish.original.source,
        }),
      };
      setDishes((current) => {
        const nextDishes = current.map((item) =>
          item.id === dish.id ? { ...item, ...patch } : item,
        );
        // Multi-dish: after Уточнить, jump to the next weak item.
        if (!signal && nextDishes.length > 1) {
          const nextIdx = worstReviewDishIndex(
            nextDishes.map((d) => {
              const flag = dishNeedsReview(d, lowConfidenceThreshold);
              return {
                confidence: d.original.confidence,
                calories: Number(d.calories) || 0,
                missingCalories: flag.missingCalories,
                missingMacros: flag.missingMacros,
                lowConfidence: flag.lowConfidence,
              };
            }),
          );
          const stillNeeds = dishNeedsReview(nextDishes[nextIdx]!, lowConfidenceThreshold);
          if (
            stillNeeds.lowConfidence ||
            stillNeeds.missingCalories ||
            stillNeeds.missingMacros
          ) {
            queueMicrotask(() => setActiveDish(nextIdx));
          }
        }
        return nextDishes;
      });
      if (!previewUrl && data.imagePath && (dishes.length === 1 || !imagePath.trim())) {
        setImagePath(data.imagePath);
      }
      const sourceLabel = next.source ? RECOGNITION_SOURCE_LABELS[next.source] : undefined;
      setLookupMessage(sourceLabel ?? "Калорийность и БЖУ обновлены по названию блюда");
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        return;
      }
      setError(humanizeClientFetchError(err, "Ошибка поиска"));
    } finally {
      if (!signal) {
        setSearchingId(null);
      }
    }
  }

  async function runLookupPool(targets: DishDraft[], concurrency = 3) {
    const controller = new AbortController();
    lookupAbortRef.current?.abort();
    lookupAbortRef.current = controller;
    let index = 0;
    let completed = 0;
    const total = targets.length;
    setLookupMessage(`Уточняем БЖУ: 0/${total}…`);

    async function worker() {
      while (index < targets.length) {
        if (controller.signal.aborted) {
          return;
        }
        const current = targets[index]!;
        index += 1;
        await handleLookup(current, undefined, controller.signal);
        completed += 1;
        if (!controller.signal.aborted) {
          setLookupMessage(`Уточняем БЖУ: ${completed}/${total}…`);
        }
      }
    }

    await Promise.all(Array.from({ length: Math.min(concurrency, targets.length) }, () => worker()));
    if (!controller.signal.aborted) {
      setLookupMessage(`Готово: уточнено ${completed} из ${total}`);
    }
  }

  async function buildSavePayload(dish: DishDraft, mealGroupId?: string) {
    const calorieError = photoConfirmCaloriesError(dish.calories);
    const parsedCalories = caloriesFromField(dish.calories);
    if (!dish.dishName.trim() || calorieError || parsedCalories == null) {
      throw new Error(calorieError ?? "Проверьте название и калорийность каждого блюда");
    }

    const parsedProtein = parseOptionalNumber(dish.protein);
    const parsedFat = parseOptionalNumber(dish.fat);
    const parsedCarbs = parseOptionalNumber(dish.carbs);
    const parsedFiber = parseOptionalNumber(dish.fiber);
    const parsedSugar = parseOptionalNumber(dish.sugar);
    const parsedPortion = parseOptionalNumber(dish.portionGrams);

    const wasCorrected = wasRecognitionCorrected(
      {
        dishName: dish.dishName,
        calories: parsedCalories,
        protein: parsedProtein,
        fat: parsedFat,
        carbs: parsedCarbs,
        fiber: parsedFiber,
        sugar: parsedSugar,
        portionGrams: parsedPortion,
      },
      dish.original,
    );

    const eatenAt = dateKeyAndTimeToIso(selectedDate, eatenTime, timezone);
    if (!eatenAt) {
      throw new Error("Укажите корректное время приёма");
    }

    return {
      date: selectedDate,
      dishName: dish.dishName.trim(),
      calories: parsedCalories,
      protein: parsedProtein,
      fat: parsedFat,
      carbs: parsedCarbs,
      fiber: parsedFiber,
      sugar: parsedSugar,
      portionGrams: dish.portionGrams ? Number(dish.portionGrams) : undefined,
      confidence: dish.original.confidence,
      imagePath: imagePath || undefined,
      mealGroupId,
      mealType: mealType || undefined,
      eatenAt,
      wasCorrected,
      originalDish: decodeHtmlEntities(dish.original.dishName),
      originalCalories: dish.original.calories,
      originalProtein:
        dish.original.protein !== undefined ? Number(dish.original.protein) : undefined,
      originalFat: dish.original.fat !== undefined ? Number(dish.original.fat) : undefined,
      originalCarbs: dish.original.carbs !== undefined ? Number(dish.original.carbs) : undefined,
      originalFiber: dish.original.fiber !== undefined ? Number(dish.original.fiber) : undefined,
      originalSugar: dish.original.sugar !== undefined ? Number(dish.original.sugar) : undefined,
      recognitionSource: dish.original.source,
      photoKind: dish.original.photoKind,
      barcode: dish.original.barcode,
      brand: dish.original.brand,
      lookupMode: dish.original.lookupMode,
      ...(hungerBefore != null ? { hungerBefore } : {}),
      ...(hungerAfter != null ? { hungerAfter } : {}),
    };
  }

  async function handleLookupAll(opts?: { forceAll?: boolean }) {
    const forceAll = Boolean(opts?.forceAll);
    const targets = forceAll
      ? dishes.filter((dish) => dish.dishName.trim().length > 0)
      : dishes.filter((dish) => {
          const review = dishNeedsReview(dish, lowConfidenceThreshold);
          return review.lowConfidence || review.missingCalories || review.missingMacros;
        });
    if (targets.length === 0) {
      setLookupMessage(
        forceAll
          ? "Нет позиций для уточнения — укажите название"
          : "Все позиции уже выглядят достаточно точными",
      );
      return;
    }

    setSearchingId("all");
    setError(null);
    setLookupMessage(null);

    try {
      await runLookupPool(targets, 3);
      if (!lookupAbortRef.current?.signal.aborted) {
        setLookupMessage(`Уточнено ${targets.length} из ${dishes.length}`);
      }
    } finally {
      setSearchingId(null);
    }
  }

  async function handleSave() {
    if (savingRef.current) return;
    const hits = Array.from(
      new Set(
        dishes.flatMap((dish) => {
          const brand = dish.original.brand?.trim();
          const text = brand ? `${dish.dishName} ${brand}` : dish.dishName;
          return matchAllergensInText(text, userAllergens);
        }),
      ),
    );
    if (allergens && hits.length > 0 && !allergenAck) {
      setError("Сначала подтвердите проверку аллергенов — чекбокс выше.");
      const allergenDishIndex = dishes.findIndex((dish) => {
        const brand = dish.original.brand?.trim();
        const text = brand ? `${dish.dishName} ${brand}` : dish.dishName;
        return matchAllergensInText(text, userAllergens).length > 0;
      });
      if (allergenDishIndex >= 0 && dishes.length > 1) {
        setActiveDish(allergenDishIndex);
      }
      window.requestAnimationFrame(() => {
        allergenBlockRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        const allergenChip =
          allergenDishIndex >= 0
            ? document.querySelector<HTMLButtonElement>(
                `[data-allergen-dish="${allergenDishIndex}"]`,
              )
            : null;
        if (allergenChip) {
          allergenChip.focus();
          return;
        }
        const checkbox = allergenBlockRef.current?.querySelector("input[type='checkbox']");
        if (checkbox instanceof HTMLInputElement) {
          checkbox.focus();
        }
      });
      return;
    }
    savingRef.current = true;
    // Block draft writes for the whole attempt — success/queue clear; soft failure reopens.
    persistClosedRef.current = true;
    setSaving(true);
    setError(null);
    if (persistTimerRef.current != null) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }

    try {
      const slot = (mealType || null) as FoodConfirmSlot | null;
      const confirmDishes = dishes.map((dish) => {
        const grams = parseOptionalNumber(dish.portionGrams);
        const fromPhoto = foodConfirmFromRecognition(
          {
            ...dish.original,
            dishName: dish.dishName,
            calories: Number(dish.calories) || 0,
            protein: parseOptionalNumber(dish.protein),
            fat: parseOptionalNumber(dish.fat),
            carbs: parseOptionalNumber(dish.carbs),
            portionGrams: grams,
          },
          dish.original.photoKind === "barcode" ||
            (dish.original.source ?? "").includes("barcode")
            ? "barcode"
            : "photo",
          slot,
        );
        return {
          ...fromPhoto,
          grams: grams != null && grams > 0 ? Math.round(grams) : null,
          kcal: Number(dish.calories) > 0 ? Math.round(Number(dish.calories)) : fromPhoto.kcal,
          protein: parseOptionalNumber(dish.protein) ?? fromPhoto.protein,
          fat: parseOptionalNumber(dish.fat) ?? fromPhoto.fat,
          carbs: parseOptionalNumber(dish.carbs) ?? fromPhoto.carbs,
          imagePath: imagePath || undefined,
        };
      });
      const prepared = prepareFoodConfirmSave(confirmDishes);
      if (!prepared.ok) {
        persistClosedRef.current = false;
        setError(prepared.error);
        if (autoCommitRef.current) setAutoHold(false);
        return;
      }

      const mealGroupId = dishes.length > 1 ? crypto.randomUUID() : undefined;
      const payloads = await Promise.all(
        dishes.map(async (dish) => {
          const payload = await buildSavePayload(dish, mealGroupId);
          let clientRequestId = requestIdsRef.current.get(dish.id);
          if (!clientRequestId) {
            clientRequestId = crypto.randomUUID();
            requestIdsRef.current.set(dish.id, clientRequestId);
          }
          return { ...payload, clientRequestId };
        }),
      );
      const rememberedCorrection = payloads.some((payload) => payload.wasCorrected);
      const saveFlags = dishes.map((dish) => dishNeedsReview(dish, lowConfidenceThreshold));
      const saveTotalCalories = payloads.reduce((sum, p) => sum + (Number(p.calories) || 0), 0);
      const softSave = canSaveAsIs({
        anyLowConfidence: saveFlags.some((flag) => flag.lowConfidence),
        anyMissingCalories: saveFlags.some((flag) => flag.missingCalories),
        anyMissingMacros: saveFlags.some((flag) => flag.missingMacros),
        totalCalories: saveTotalCalories,
      });

      const result = await postConfirmedMeals(selectedDate, payloads);
      if (!result.ok) {
        if (result.queued) {
          stopPersistingDraft({ clearDraft: true });
          onSaveQueued?.();
          const queued = `${result.error}. Сохранение в очереди — отправим, когда сеть появится.`;
          setError(queued);
          announce(saveErrorMessage(queued));
        } else {
          persistClosedRef.current = false;
          setError(result.error);
          announce(saveErrorMessage(result.error));
        }
        if (autoCommitRef.current) setAutoHold(false);
        return;
      }

      trackFirstMealSaveGoal();
      trackMealSavedGoal();
      trackFirstConfirmSaveGoal();
      if (softSave) trackConfirmSaveAsIsGoal();
      stopPersistingDraft({ clearDraft: true });
      const savedName = dishes
        .map((dish) => dish.dishName.trim())
        .filter(Boolean)
        .join(", ");
      announce(savedFoodMessage(savedName));
      triggerHaptic();
      if (supersedeIds && supersedeIds.length > 0) {
        await Promise.all(
          supersedeIds.map((id) =>
            fetch(withBasePath(`/api/meals/${id}`), { method: "DELETE" }).catch(() => null),
          ),
        );
      }
      onSaved({
        rememberedCorrection,
        savedCount: result.savedCount,
        totalCalories: saveTotalCalories,
        softSave,
        auto: autoCommitRef.current,
        mealIds: result.mealIds,
      });
    } catch (err) {
      persistClosedRef.current = false;
      const message = err instanceof Error ? err.message : "Не удалось сохранить";
      setError(message);
      if (autoCommitRef.current) setAutoHold(false);
      announce(saveErrorMessage(message));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const hasImage = Boolean(heroSrc);
  const multi = dishes.length > 1;
  const totalCalories = dishes.reduce((sum, dish) => sum + (Number(dish.calories) || 0), 0);
  const bulkLookupRunning = searchingId === "all";
  const formDisabled = dishFormDisabled(saving, searchingId);
  const searching = searchingId !== null;
  const reviewFlags = dishes.map((dish) => dishNeedsReview(dish, lowConfidenceThreshold));
  const anyMissingCalories = reviewFlags.some((flag) => flag.missingCalories);
  const anyMissingMacros = reviewFlags.some((flag) => flag.missingMacros);
  const anyLowConfidence = reviewFlags.some((flag) => flag.lowConfidence);
  const needsReview = anyMissingCalories || anyMissingMacros || anyLowConfidence;
  const lowConfidenceDishes = dishes.filter(
    (dish) => dishNeedsReview(dish, lowConfidenceThreshold).lowConfidence,
  );
  const lowestConfidenceDish =
    lowConfidenceDishes.length > 0
      ? lowConfidenceDishes.reduce((worst, dish) =>
          dish.original.confidence < worst.original.confidence ? dish : worst,
        )
      : null;
  const reviewTargetDish = (() => {
    if (!needsReview || dishes.length === 0) return null;
    const active = dishes[Math.min(activeDish, dishes.length - 1)];
    if (active) {
      const flag = dishNeedsReview(active, lowConfidenceThreshold);
      if (flag.lowConfidence || flag.missingCalories || flag.missingMacros) return active;
    }
    const worstIdx = worstReviewDishIndex(
      dishes.map((dish, i) => ({
        confidence: dish.original.confidence,
        calories: Number(dish.calories) || 0,
        missingCalories: reviewFlags[i]!.missingCalories,
        missingMacros: reviewFlags[i]!.missingMacros,
        lowConfidence: reviewFlags[i]!.lowConfidence,
      })),
    );
    return dishes[worstIdx] ?? lowestConfidenceDish;
  })();
  const reviewCta = confirmReviewPrimaryCta({
    enriching,
    enrichmentTimedOut: Boolean(recognition.enrichmentTimedOut),
    needsReview,
    multi,
    missingMacros: anyMissingMacros,
    missingCalories: anyMissingCalories,
  });
  const saveAsIs = canSaveAsIs({
    anyLowConfidence,
    anyMissingCalories,
    anyMissingMacros,
    totalCalories,
  });
  const saveLabel = confirmSaveButtonLabel({
    saving,
    enriching,
    multi,
    saveAsIs,
    mealType,
    totalCalories,
  });
  const mealSlots = Object.keys(MEAL_TYPE_LABELS) as MealType[];
  const softSaveBasisDish =
    dishes.find((d) => d.original.lookupMode || d.original.brand) ?? dishes[0];
  const softSaveHint = saveAsIsHint({
    anyMissingMacros,
    anyLowConfidence,
    lookupMode: softSaveBasisDish?.original.lookupMode,
    brand: softSaveBasisDish?.original.brand,
  });
  const skimTrustLine = confirmSkimTrustLine({
    enriching,
    enrichmentTimedOut: Boolean(recognition.enrichmentTimedOut),
    needsReview,
    anyMissingCalories,
    anyMissingMacros,
    anyLowConfidence,
    multi,
    lowConfidenceCount: lowConfidenceDishes.length,
    dishCount: dishes.length,
    lowestConfidencePercent: lowestConfidenceDish
      ? formatConfidencePercent(lowestConfidenceDish.original.confidence)
      : null,
    photoKind:
      lowestConfidenceDish?.original.photoKind ??
      dishes[0]?.original.photoKind ??
      recognition.photoKind,
  });
  const skimTone =
    !multi && dishes[0]
      ? getConfidenceTone(dishes[0].original.confidence, lowConfidenceThreshold)
      : anyLowConfidence
        ? "low"
        : "high";
  const allergenHits = !allergens
    ? []
    : Array.from(
    new Set(
      dishes.flatMap((dish) => {
        const brand = dish.original.brand?.trim();
        const text = brand ? `${dish.dishName} ${brand}` : dish.dishName;
        return matchAllergensInText(text, userAllergens);
      }),
    ),
  );
  const renderDishFields = (dish: DishDraft, index: number) => (
    <DishFields
      key={dish.id}
      dish={dish}
      index={index}
      multi={multi}
      searching={searchingId === dish.id}
      lookupDisabled={dishLookupDisabled(dish.id, saving, searchingId, enriching)}
      formDisabled={formDisabled}
      canRemove={multi}
      review={reviewFlags[index]!}
      hideCalories={hideCalories}
      hideInlineLookupCta={!lookup || Boolean(reviewCta)}
      lookupEnabled={lookup}
      onChange={(patch) => updateDish(dish.id, patch)}
      onBaselineChange={(patch) =>
        updateDish(dish.id, { ...patch, baseline: captureBaseline(dish, patch) })
      }
      onPortionChange={(value) => handlePortionChange(dish, value)}
      onLookup={(name) => void handleLookup(dish, name)}
      onApplyAlternative={(alt) => {
        const targetPortion = per100
          ? portionAfterProductLookup({
              currentGrams: Number(dish.portionGrams) > 0 ? Number(dish.portionGrams) : null,
              originalGrams:
                dish.original.portionGrams && dish.original.portionGrams > 0
                  ? dish.original.portionGrams
                  : null,
              lookedGrams: alt.portionGrams,
            })
          : Number(dish.portionGrams) > 0
            ? Number(dish.portionGrams)
            : Number(dish.original.portionGrams) > 0
              ? Number(dish.original.portionGrams)
              : 100;
        if (targetPortion == null) {
          const density = per100FromLookup(alt);
          updateDish(dish.id, {
            dishName: decodeHtmlEntities(alt.dishName),
            calories: "",
            protein: "",
            fat: "",
            carbs: "",
            fiber: "",
            sugar: "",
            portionGrams: "",
            baseline: null,
            original: {
              ...dish.original,
              dishName: alt.dishName,
              calories: 0,
              portionGrams: undefined,
              per100g: {
                calories: density.calories,
                protein: density.protein,
                fat: density.fat,
                carbs: density.carbs,
              },
            },
          });
          setLookupMessage(`${density.calories} ккал на 100 г — укажите порцию`);
          return;
        }

        const merged = applyAlternativeToPortion(dish.original, alt, targetPortion);

        updateDish(dish.id, {
          dishName: decodeHtmlEntities(merged.dishName),
          calories: String(merged.calories),
          protein: merged.protein !== undefined ? formatMacro(merged.protein) : "",
          fat: merged.fat !== undefined ? formatMacro(merged.fat) : "",
          carbs: merged.carbs !== undefined ? formatMacro(merged.carbs) : "",
          fiber: merged.fiber !== undefined ? formatMacro(merged.fiber) : "",
          sugar: merged.sugar !== undefined ? formatMacro(merged.sugar) : "",
          portionGrams: String(merged.portionGrams),
          baseline: nutritionBaselineFromRecognition({
            ...dish.original,
            ...merged,
          }),
        });
        setLookupMessage("Вариант применён");
      }}
      onRemove={() => {
        dishesListTouchedRef.current = true;
        setDishes((current) => current.filter((item) => item.id !== dish.id));
        setActiveDish((value) => Math.max(0, Math.min(value, dishes.length - 2)));
      }}
    />
  );

  useEffect(() => {
    if (suspendAutoSave || !autoOn) {
      setAutoHold(false);
      return;
    }
    if (!settingsReady || !allergensReady || enriching) return;
    if (autoTriedRef.current) return;
    const tone =
      dishes.length === 1
        ? getConfidenceTone(dishes[0]!.original.confidence, lowConfidenceThreshold)
        : "low";
    const saveNow = shouldAutoSaveConfident({
      enabled: true,
      tone,
      dishCount: dishes.length,
      hasAllergen: allergenHits.length > 0,
    });
    if (!saveNow) {
      setAutoHold(false);
      return;
    }
    autoTriedRef.current = true;
    autoCommitRef.current = true;
    setAutoHold(true);
    void handleSave();
    // handleSave читает актуальные блюда; повторный запуск режет autoTriedRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suspendAutoSave, autoOn, settingsReady, allergensReady, enriching, lowConfidenceThreshold, dishes, allergenHits]);

  function toggleAutoSave(next: boolean) {
    setAutoOn(next);
    writeStoredAutoSaveConfident(next);
    onAutoSaveConfidentChange?.(next);
    void fetch(withBasePath("/api/ui-prefs"), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ autoSaveConfident: next }),
    }).catch(() => {
      // локально уже записано
    });
  }

  if (autoHold && !error) {
    return (
      <p className="px-4 py-6 text-sm text-[var(--muted)]" role="status">
        Сохраняем…
      </p>
    );
  }

  return (
    <section
      id="food-add-panel"
      className="confirm-card-section confirm-family !p-0 overflow-hidden md:p-6"
    >
      <div className="flex flex-col gap-5 p-4 md:p-0">
        {hasImage ? (
          <div className="confirm-hero -mx-4 -mt-4 md:mx-0 md:mt-0 md:rounded-[1.35rem]">
            {!imageLoaded ? (
              <div className="absolute inset-0 animate-pulse bg-[var(--accent-soft)]" aria-hidden />
            ) : null}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={heroImgRef}
              src={heroSrc}
              alt={dishes.map((dish) => dish.dishName).join(", ") || "Фото блюда"}
              onLoad={handleHeroLoad}
              onError={handleHeroError}
              className={imageLoaded ? "" : "opacity-0"}
            />
            {/* Sheet already titles «Проверьте…» — overlay only names the dish */}
            <div className="confirm-hero-overlay">
              <p className="confirm-hero-caption">
                {hideCalories
                  ? dishes[0]?.dishName || "Порция"
                  : multi
                    ? `${dishes.length} позиций · ${totalCalories || "—"} ккал`
                    : dishes[0]?.dishName || "Порция и калории"}
              </p>
            </div>
          </div>
        ) : (
          <div className="confirm-card-titleblock">
            <h2 className="font-display text-xl font-semibold tracking-tight">Проверь и запиши</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Поправьте граммы — ккал пересчитаются. Одна кнопка ниже.
            </p>
          </div>
        )}

        {/* Soft status only while enriching — keeps skim free of trust wall. */}
        {enriching ? (
          <p className="rounded-xl border border-[var(--border-quiet)] bg-[var(--accent-soft)] px-3 py-2 text-sm font-semibold text-[var(--accent-ink)]">
            {hideCalories
              ? "Можно записать"
              : totalCalories > 0
                ? `${totalCalories} ккал — можно записать`
                : "Уточняем по базе — можно записать"}
          </p>
        ) : null}

        <div className="quick-slots" role="radiogroup" aria-label="Приём пищи">
          {mealSlots.map((key) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={mealType === key}
              className={`quick-slot${mealType === key ? " quick-slot--on" : ""}`}
              disabled={formDisabled}
              onClick={() => setMealType(key)}
            >
              {MEAL_TYPE_LABELS[key]}
            </button>
          ))}
        </div>

        <HungerScale
          before={hungerBefore}
          after={hungerAfter}
          onBefore={setHungerBefore}
          onAfter={setHungerAfter}
          disabled={formDisabled}
        />

        <div className="flex flex-col gap-4">
          <div className="confirm-dish-list" aria-label="Позиции на фото">
            <p className="confirm-dish-list-hint">
              {multi
                ? `Нашёл ${dishes.length} блюд — проверь граммы`
                : "Нашёл блюдо — проверь граммы"}
            </p>
            {dishes.map((dish, index) => {
              const brand = dish.original.brand?.trim();
              const text = brand ? `${dish.dishName} ${brand}` : dish.dishName;
              const dishAllergenHits = matchAllergensInText(text, userAllergens);
              const flags = reviewFlags[index];
              return (
                <Fragment key={dish.id}>
                  <ConfirmDishRow
                    dish={dish}
                    index={index}
                    active={index === activeDish}
                    allergen={dishAllergenHits.length > 0}
                    flag={flags?.missingMacros ? "БЖУ?" : flags?.lowConfidence ? "?" : null}
                    flagTitle={
                      dishAllergenHits.length > 0
                        ? `Возможен аллерген: ${dishAllergenHits.map((id) => allergenLabel(id)).join(", ")}`
                        : flags?.missingMacros
                          ? "Есть ккал, нет БЖУ — откройте и нажмите «Уточнить»"
                          : flags?.lowConfidence
                            ? "Слабая уверенность — откройте и нажмите «Уточнить»"
                            : undefined
                    }
                    disabled={formDisabled}
                    hideCalories={hideCalories}
                    onSelect={() => setActiveDish((v) => (v === index ? -1 : index))}
                    onPortion={(value) => handlePortionChange(dish, value)}
                    onApplyAlternative={
                      lookup
                        ? (alt) => {
                      const targetPortion = per100
                        ? portionAfterProductLookup({
                            currentGrams: Number(dish.portionGrams) > 0 ? Number(dish.portionGrams) : null,
                            originalGrams:
                              dish.original.portionGrams && dish.original.portionGrams > 0
                                ? dish.original.portionGrams
                                : null,
                            lookedGrams: alt.portionGrams,
                          })
                        : Number(dish.portionGrams) > 0
                          ? Number(dish.portionGrams)
                          : Number(dish.original.portionGrams) > 0
                            ? Number(dish.original.portionGrams)
                            : 100;
                      if (targetPortion == null) {
                        const density = per100FromLookup(alt);
                        updateDish(dish.id, {
                          dishName: decodeHtmlEntities(alt.dishName),
                          calories: "",
                          protein: "",
                          fat: "",
                          carbs: "",
                          portionGrams: "",
                          baseline: null,
                          original: {
                            ...dish.original,
                            dishName: alt.dishName,
                            calories: 0,
                            portionGrams: undefined,
                            per100g: {
                              calories: density.calories,
                              protein: density.protein,
                              fat: density.fat,
                              carbs: density.carbs,
                            },
                          },
                        });
                        setLookupMessage(`${density.calories} ккал на 100 г — укажите порцию`);
                        return;
                      }
                      const merged = applyAlternativeToPortion(
                        dish.original,
                        alt,
                        targetPortion,
                      );
                      updateDish(dish.id, {
                        dishName: decodeHtmlEntities(merged.dishName),
                        calories: String(merged.calories),
                        protein:
                          merged.protein !== undefined ? formatMacro(merged.protein) : "",
                        fat: merged.fat !== undefined ? formatMacro(merged.fat) : "",
                        carbs: merged.carbs !== undefined ? formatMacro(merged.carbs) : "",
                        fiber: merged.fiber !== undefined ? formatMacro(merged.fiber) : "",
                        sugar: merged.sugar !== undefined ? formatMacro(merged.sugar) : "",
                        portionGrams: String(merged.portionGrams),
                        baseline: nutritionBaselineFromRecognition({
                          ...dish.original,
                          ...merged,
                        }),
                      });
                        }
                        : undefined
                    }
                  />
                  {index === activeDish ? renderDishFields(dish, index) : null}
                </Fragment>
              );
            })}
            <div className="quick-total confirm-quick-total">
              {hideCalories ? (
                <button
                  type="button"
                  className="btn btn-secondary min-h-11 px-3 text-sm"
                  onClick={() => setShowCalories(true)}
                >
                  Показать калории
                </button>
              ) : (
                <b>{totalCalories || "—"} ккал</b>
              )}
              <span>
                {dishes.length}{" "}
                {dishes.length === 1 ? "позиция" : dishes.length < 5 ? "позиции" : "позиций"}
              </span>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-secondary self-start text-sm"
            disabled={formDisabled}
            onClick={() => {
              dishesListTouchedRef.current = true;
              setDishes((current) => {
                const next = [
                  ...current,
                  draftFromRecognition(
                    { dishName: "", calories: 0, confidence: 0.5, photoKind: "meal" },
                    `new-${Date.now()}`,
                  ),
                ];
                setActiveDish(next.length - 1);
                return next;
              });
            }}
          >
            Добавить блюдо
          </button>
        </div>

        {dishes.map((dish) => {
          const grams = Number(dish.portionGrams);
          const warning = foodConfirmEnergyWarning({
            name: dish.dishName,
            grams: grams > 0 ? grams : null,
            unit: "г",
            kcal: Number(dish.calories) > 0 ? Number(dish.calories) : null,
            protein: Number.isFinite(Number(dish.protein)) ? Number(dish.protein) : null,
            fat: Number.isFinite(Number(dish.fat)) ? Number(dish.fat) : null,
            carbs: Number.isFinite(Number(dish.carbs)) ? Number(dish.carbs) : null,
            mealSlot: null,
            source: dish.original.photoKind === "barcode" ? "barcode" : "photo",
          });
          return warning ? (
            <p key={`${dish.id}-energy`} className="text-sm font-semibold text-amber-800">
              {dish.dishName}: {warning}
            </p>
          ) : null;
        })}
        {lookupMessage ? <p className="text-sm text-[var(--accent)]">{lookupMessage}</p> : null}
        {error ? (
          <div className="rounded-xl bg-red-50 px-3 py-2">
            {error.split("\n").map((line, i) => (
              <p key={i} className="text-sm text-red-600">{line}</p>
            ))}
          </div>
        ) : null}

        <label className="flex min-h-11 cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            className="mt-1 h-5 w-5 rounded border-[var(--border-quiet)]"
            checked={autoOn}
            onChange={(event) => toggleAutoSave(event.target.checked)}
          />
          <span>
            <span className="block text-sm font-medium text-[var(--foreground)]">
              Сохранять сразу, если уверенность высокая
            </span>
            <span className="mt-0.5 block text-xs text-[var(--muted)]">
              Одно блюдо без аллергенов. По умолчанию выключено.
            </span>
          </span>
        </label>

        <ConfirmTrustSkim
          allergenHits={allergenHits}
          allergenAck={allergenAck}
          onAllergenAckChange={setAllergenAck}
          allergenBlockRef={allergenBlockRef}
          skimTrustLine={skimTrustLine}
          saveAsIs={saveAsIs}
          saving={saving}
          softSaveHint={softSaveHint}
          anyMissingCalories={anyMissingCalories}
          enriching={enriching}
        />

        {/* Details above sticky dock — otherwise «Подробнее» hangs under Save/Cancel */}
        <ConfirmDetailsFold
          multi={multi}
          dishes={dishes}
          skimTone={skimTone}
          anyLowConfidence={anyLowConfidence}
          lowConfidenceDishesLength={lowConfidenceDishes.length}
          lowConfidenceThreshold={lowConfidenceThreshold}
          mealType={mealType}
          eatenTime={eatenTime}
          saving={saving}
          searching={searching}
          onRerunWithContext={onRerunWithContext}
          lowestConfidenceDish={lowestConfidenceDish}
          recognition={recognition}
          totalCalories={totalCalories}
          onMealTypeToggle={setMealType}
          onEatenTimeChange={setEatenTime}
        />

        <ConfirmStickyActions
          multi={multi}
          dishesLength={dishes.length}
          totalCalories={totalCalories}
          needsReview={needsReview}
          reviewCta={reviewCta}
          formDisabled={formDisabled}
          reviewTargetDish={reviewTargetDish}
          searchingId={searchingId}
          bulkLookupRunning={bulkLookupRunning}
          dishes={dishes}
          onSetActiveDish={setActiveDish}
          onLookupAll={(opts) => void handleLookupAll(opts)}
          onLookup={(dish) => void handleLookup(dish)}
          saving={saving}
          searching={searching}
          anyMissingCalories={anyMissingCalories}
          enriching={enriching}
          enrichmentTimedOut={Boolean(recognition.enrichmentTimedOut)}
          saveLabel={saveLabel}
          lookupEnabled={lookup}
          onSave={() => void handleSave()}
          onCancel={() => {
            stopPersistingDraft({ clearDraft: true });
            onCancel();
          }}
        />
      </div>
    </section>
  );
}
