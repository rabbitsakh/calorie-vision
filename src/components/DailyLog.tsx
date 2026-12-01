"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DayEventRow, FeedTimelineItem, PlannedSlotRow, feedTimeLabel } from "@/components/DayEventRow";
import { QuietKcal } from "@/components/QuietKcal";
import { useCalmPrefs } from "@/components/use-calm-prefs";
import {
  mealItemTimeMs,
  placeDayEvents,
  type DayFeedEvent,
  type PlannedSlot,
} from "@/lib/day-feed-events";
import { DailyLogEmpty } from "@/components/DailyLogEmpty";
import { DayMacroSummary } from "@/components/DayMacroSummary";
import { DiarySticker } from "@/components/DiarySticker";
import { DietTargets } from "@/components/DietTargets";
import { useOptionalRationDay } from "@/components/RationDayProvider";
import { announce, cancelledMessage } from "@/lib/live-announce";
import { nextUndoDeadline } from "@/lib/undo-deadline";
import { FlameIcon } from "@/components/StreakIcon";
import type { DayMealsResponse, MealEntry } from "@/types";
import {
  formatDateWords,
  shiftDateKey,
} from "@/lib/dates";
import { emptyDayMode } from "@/lib/empty-day";
import { emitMascotReaction } from "@/lib/mascot-reactions";
import { requestOpenFoodText } from "@/lib/open-food-camera";
import { markStarterSignal } from "@/lib/starter-quests";
import { withBasePath } from "@/lib/paths";
import { decodeHtmlEntities } from "@/lib/html-text";
import {
  addMealTotals,
  appendPendingDelete,
  buildDiaryDisplayRows,
  collectHiddenMealIds,
  filterMealsResponse,
  mealListItemKey,
  mergeEntriesAfterUndo,
  pendingDeleteAnchor,
  pruneConfirmedTombstones,
  subtractMealTotals,
  type PendingDeleteSlot,
} from "@/lib/diary-delete-slots";
import { pluralDays } from "@/lib/russian-text";
import {
  diaryHasMealTypes,
  MEAL_TYPE_SECTION_ORDER,
  matchesDiarySourceFilter,
  mealTypeForListItem,
  organizeDiaryByMealType,
  sectionLabel,
  type DiarySourceFilter,
  type MealTypeSection,
} from "@/lib/diary-meal-sections";
import { DEFAULT_LOW_CONFIDENCE_THRESHOLD } from "@/lib/ai/recognition-confidence-calibration";
import { parseAllergensJson, type AllergenId } from "@/lib/allergens";
import { groupMealEntries } from "@/lib/meal-groups";
import { MealListRow, MealSectionHeader } from "@/components/DailyLogMealCards";
import type { EditPatch } from "@/components/DailyLogInlineEdit";
import { isLikelyOfflineError } from "@/lib/connectivity";
import { formatTrainingNormSplit } from "@/lib/training-day";
import {
  enqueueFailedDelete,
  enqueueFailedPatch,
  enqueueFailedSave,
  removeMealDraft,
} from "@/lib/meal-draft-queue";
import { buildMealTemplatePayload } from "@/lib/meal-template";
import { newestHungerPromptId } from "@/lib/hunger-scale";
import { undoTargetsQueue, useUndoAction } from "@/lib/undo-action";
import { MEAL_TYPE_LABELS, type MealType } from "@/types";
import {
  cachedYesterdayMealCount,
  copyYesterdayEntriesFromCache,
} from "@/lib/copy-yesterday-from-cache";

/** Inline undo row — expiry handled by DailyLog parent timer (survives re-renders). */
function UndoToast({
  message,
  onUndo,
}: {
  message: string;
  onUndo: () => void;
}) {
  return (
    <div className="undo-toast flex min-h-[4.5rem] items-center justify-between gap-3 rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent-ink)] px-4 py-3 text-sm text-white shadow-lg">
      <span className="min-w-0">
        <span className="block text-xs font-medium uppercase tracking-wide text-white/70">Удалено</span>
        <span className="mt-0.5 block truncate font-medium">{message}</span>
      </span>
      <button
        type="button"
        className="shrink-0 rounded-lg bg-white/20 px-3 py-1.5 text-xs font-semibold hover:bg-white/30"
        onClick={onUndo}
      >
        Отменить
      </button>
    </div>
  );
}

const UNDO_DELETE_MS = 5000;

type DailyLogProps = {
  selectedDate: string;
  refreshKey: number;
  onChanged?: () => void;
  onTotalsChange?: (calories: number) => void;
  compact?: boolean;
  /** Wave A/D: meal feed without heavy card chrome. */
  sceneFeed?: boolean;
  timezone?: string | null;
  /** Primary empty-state CTA — open «+» picker; optional mealType from diary filter. */
  onAddFood?: (mealType?: string) => void;
  /** Secondary empty-state CTA — text entry. */
  onAddFoodText?: () => void;
  /** «Лента дня»: gym / weigh-in rows placed by time among meals. */
  dayEvents?: DayFeedEvent[];
  /** Today: dashed «что дальше» slots after the last row. */
  plannedSlots?: PlannedSlot[];
};

export function DailyLog({
  selectedDate,
  refreshKey,
  onChanged,
  onTotalsChange,
  compact,
  sceneFeed = false,
  timezone,
  onAddFood,
  onAddFoodText,
  dayEvents,
  plannedSlots,
}: DailyLogProps) {
  const day = useOptionalRationDay();
  const { hideNumbers } = useCalmPrefs();
  const [showDayNumbers, setShowDayNumbers] = useState(false);
  const [entries, setEntries] = useState<MealEntry[]>([]);
  const [totals, setTotals] = useState({ calories: 0, protein: 0, fat: 0, carbs: 0, fiber: 0, sugar: 0 });
  const [userAllergens, setUserAllergens] = useState<AllergenId[]>([]);
  const [daySummary, setDaySummary] = useState<
    Pick<
      DayMealsResponse,
      "comparison" | "calorieTone" | "weightKg" | "dietLabel" | "sex" | "calorieExplanation" | "trainingDay"
    >
  >({
    comparison: null,
    calorieTone: null,
    weightKg: null,
    dietLabel: null,
    sex: null,
    calorieExplanation: null,
    trainingDay: null,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingDeletes, setPendingDeletes] = useState<PendingDeleteSlot[]>([]);
  const editUndo = useUndoAction<
    | { kind: "patch"; before: MealEntry }
    | { kind: "copy"; ids: string[] }
  >();
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [hungerNow, setHungerNow] = useState<number | null>(null);
  const [streakDays, setStreakDays] = useState<number>(0);
  const [showNormDetails, setShowNormDetails] = useState(() => {
    // Wave 1: scene feed keeps first fold = meals only; norm stays collapsed.
    if (sceneFeed) return false;
    if (typeof window === "undefined") return !compact;
    if (!compact) return true;
    try {
      // First visit (no flag): open meal budget by default (#18)
      return localStorage.getItem("ration-norm-details") !== "0";
    } catch {
      return true;
    }
  });
  const [showFeedFilters, setShowFeedFilters] = useState(false);
  const attemptedImageMealIds = useRef(new Set<string>());
  const tombstoneMealIdsRef = useRef(new Set<string>());
  const confirmingDeleteKeysRef = useRef(new Set<string>());
  const selectedDateRef = useRef(selectedDate);
  selectedDateRef.current = selectedDate;
  const dayRefresh = day?.refresh;
  const dayData = day?.data ?? null;
  const dayLoading = day?.loading ?? false;
  const dayDate = day?.date;
  const hasProvider = day != null;
  const hungerPromptId = useMemo(
    () => (hungerNow == null ? null : newestHungerPromptId(entries, hungerNow)),
    [entries, hungerNow],
  );

  useEffect(() => {
    setHungerNow(Date.now());
    const timer = window.setTimeout(() => setHungerNow(Date.now()), 8500);
    return () => window.clearTimeout(timer);
  }, [entries]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const resp = await fetch(withBasePath("/api/account"), { cache: "no-store" });
        if (!resp.ok) return;
        const data = (await resp.json()) as { allergens?: unknown };
        if (!cancelled) setUserAllergens(parseAllergensJson(data.allergens));
      } catch {
        // soft hint only
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function toggleNormDetails() {
    setShowNormDetails((value) => {
      const next = !value;
      try {
        localStorage.setItem("ration-norm-details", next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  }

  const applyMeals = useCallback(
    (data: DayMealsResponse) => {
      setEntries(data.entries);
      setTotals({
        calories: data.totalCalories,
        protein: data.totalProtein ?? 0,
        fat: data.totalFat ?? 0,
        carbs: data.totalCarbs ?? 0,
        fiber: data.totalFiber ?? 0,
        sugar: data.totalSugar ?? 0,
      });
      onTotalsChange?.(data.totalCalories);
      setDaySummary({
        comparison: data.comparison ?? null,
        calorieTone: data.calorieTone ?? null,
        weightKg: data.weightKg ?? null,
        dietLabel: data.dietLabel ?? null,
        sex: data.sex ?? null,
        calorieExplanation: data.calorieExplanation ?? null,
        trainingDay: data.trainingDay ?? null,
      });
    },
    [onTotalsChange],
  );

  const loadEntries = useCallback(async (quiet = false) => {
    const date = selectedDate;
    if (!quiet) {
      setLoading(true);
      setError(null);
    }

    try {
      const response = await fetch(withBasePath(`/api/meals?date=${date}`), {
        cache: "no-store",
      });
      const data = (await response.json()) as DayMealsResponse & { error?: string };

      if (!response.ok) {
        throw new Error(data.error ?? "Не удалось загрузить день");
      }

      if (selectedDateRef.current !== date) {
        return;
      }

      applyMeals(data);
    } catch (err) {
      if (!quiet) {
        setError(err instanceof Error ? err.message : "Ошибка загрузки");
      }
    } finally {
      if (!quiet) {
        setLoading(false);
      }
    }
  }, [selectedDate, applyMeals]);

  const hiddenMealIds = useMemo(
    () => collectHiddenMealIds(pendingDeletes, tombstoneMealIdsRef.current),
    [pendingDeletes],
  );

  useEffect(() => {
    attemptedImageMealIds.current.clear();
    tombstoneMealIdsRef.current.clear();
    confirmingDeleteKeysRef.current.clear();
    setPendingDeletes([]);
  }, [selectedDate]);

  useEffect(() => {
    if (dayData?.date === selectedDate && dayData.meals) {
      // During undo window keep optimistic local entries — provider cache may be stale.
      if (pendingDeletes.length > 0) {
        setStreakDays(dayData.streak?.streak ?? 0);
        setLoading(false);
        setError(null);
        return;
      }

      pruneConfirmedTombstones(tombstoneMealIdsRef.current, dayData.meals.entries);
      const meals =
        hiddenMealIds.size > 0
          ? filterMealsResponse(dayData.meals, hiddenMealIds)
          : dayData.meals;
      applyMeals(meals);
      setStreakDays(dayData.streak?.streak ?? 0);
      setLoading(false);
      setError(null);
      return;
    }

    if (hasProvider && dayDate === selectedDate) {
      if (dayLoading || !dayData) {
        setLoading(true);
        return;
      }
    }

    if (!hasProvider) {
      void loadEntries();
    }
  }, [
    applyMeals,
    dayData,
    dayDate,
    dayLoading,
    hasProvider,
    hiddenMealIds,
    loadEntries,
    pendingDeletes.length,
    selectedDate,
  ]);

  useEffect(() => {
    if (dayData?.date === selectedDate && dayData.streak) {
      setStreakDays(dayData.streak.streak);
      return;
    }
    if (hasProvider && dayDate === selectedDate) {
      return;
    }

    void (async () => {
      try {
        const resp = await fetch(withBasePath(`/api/streak?today=${selectedDate}`), {
          cache: "no-store",
        });
        const data = (await resp.json()) as { streak?: number };
        if (resp.ok && data.streak != null) {
          setStreakDays(data.streak);
        }
      } catch {
        // streak is non-critical
      }
    })();
  }, [dayData, dayDate, hasProvider, selectedDate, refreshKey]);

  useEffect(() => {
    if (loading || error) {
      return;
    }

    const missingIds = entries
      .filter((entry) => !entry.imagePath && !attemptedImageMealIds.current.has(entry.id))
      .map((entry) => entry.id);
    const lookupWithImageIds = entries
      .filter((entry) => {
        if (!entry.imagePath || attemptedImageMealIds.current.has(`repair:${entry.id}`)) {
          return false;
        }
        const source = entry.recognitionSource?.trim() || "";
        return (
          source === "gigachat-lookup" ||
          source === "gigachat-barcode" ||
          source === "openfoodfacts-search" ||
          source === "openfoodfacts-barcode" ||
          source === "ru-name-sku" ||
          source === "custom-food" ||
          source === "off-staple-average" ||
          source === "ru-sku-cache" ||
          source === "barcode-user" ||
          source === "ru-nutrition-table"
        );
      })
      .map((entry) => entry.id);

    if (missingIds.length === 0 && lookupWithImageIds.length === 0) {
      return;
    }

    for (const id of missingIds) {
      attemptedImageMealIds.current.add(id);
    }
    for (const id of lookupWithImageIds) {
      attemptedImageMealIds.current.add(`repair:${id}`);
    }
    const date = selectedDate;

    const runBackfill = () => {
      void (async () => {
        try {
          const response = await fetch(withBasePath("/api/meals/images"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ date }),
          });
          const data = (await response.json()) as { updated?: number; repaired?: number };
          const changed = (data.updated ?? 0) + (data.repaired ?? 0);
          if (response.ok && changed > 0 && selectedDateRef.current === date) {
            if (dayRefresh) {
              void dayRefresh(true);
            } else {
              void loadEntries(true);
            }
          }
        } catch {
          // Diary still works if image lookup fails.
        }
      })();
    };

    let idleId: number | undefined;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const ric = typeof window !== "undefined"
      ? (window as Window & {
          requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
          cancelIdleCallback?: (id: number) => void;
        }).requestIdleCallback
      : undefined;
    const cic = typeof window !== "undefined"
      ? (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback
      : undefined;

    if (typeof ric === "function") {
      idleId = ric(runBackfill, { timeout: 2500 });
    } else {
      timeoutId = setTimeout(runBackfill, 200);
    }

    return () => {
      if (idleId != null && typeof cic === "function") cic(idleId);
      if (timeoutId != null) clearTimeout(timeoutId);
    };
  }, [loading, error, entries, selectedDate, loadEntries, dayRefresh]);

  async function handleEdit(id: string, patch: EditPatch) {
    const before = entries.find((entry) => entry.id === id) ?? null;
    const portionChanged =
      before != null &&
      (before.portionGrams !== (patch.portionGrams ?? null) || before.calories !== patch.calories);
    // Optimistic update so meal-type budget bars move immediately.
    // Moving to another day removes the row from this day's list.
    setEntries((prev) =>
      prev.flatMap((entry) => {
        if (entry.id !== id) return [entry];
        if (patch.date && patch.date !== selectedDate) return [];
        return [
          {
            ...entry,
            dishName: patch.dishName,
            calories: patch.calories,
            protein: patch.protein ?? null,
            fat: patch.fat ?? null,
            carbs: patch.carbs ?? null,
            fiber: patch.fiber ?? null,
            sugar: patch.sugar ?? null,
            portionGrams: patch.portionGrams ?? null,
            brand: patch.brand !== undefined ? patch.brand : entry.brand,
            lookupMode: patch.lookupMode !== undefined ? patch.lookupMode : entry.lookupMode,
            mealType:
              patch.mealType === undefined
                ? entry.mealType
                : patch.mealType === null || patch.mealType === ""
                  ? null
                  : (patch.mealType as MealEntry["mealType"]),
            eatenAt: patch.eatenAt !== undefined ? patch.eatenAt : entry.eatenAt,
            date: patch.date ?? entry.date,
          },
        ];
      }),
    );
    attemptedImageMealIds.current.delete(id);

    try {
      const response = await fetch(withBasePath(`/api/meals/${id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
        cache: "no-store",
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error ?? "Не удалось обновить запись");
      }
      if (portionChanged && before) {
        editUndo.push({ label: "Порция изменена", payload: { kind: "patch", before } });
      }
      await reloadDayAfterMutation(true);
      onChanged?.();
      emitMascotReaction("save");
    } catch (err) {
      if (isLikelyOfflineError(err)) {
        const queueId = enqueueFailedPatch(selectedDate, id, patch as unknown as Record<string, unknown>);
        if (portionChanged && before) {
          editUndo.push({
            label: "Порция изменена",
            payload: { kind: "patch", before },
            offlineQueueIds: queueId ? [queueId] : [],
          });
        }
        setActionError("Правка на устройстве — отправим при связи");
        onChanged?.();
        return;
      }
      await reloadDayAfterMutation(true);
      throw err;
    }
  }

  async function handleEatenAtChange(id: string, eatenAt: string) {
    setActionError(null);
    setEntries((prev) =>
      prev.map((entry) => (entry.id === id ? { ...entry, eatenAt } : entry)),
    );

    try {
      const response = await fetch(withBasePath(`/api/meals/${id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eatenAt }),
        cache: "no-store",
      });
      if (!response.ok) {
        await reloadDayAfterMutation(true);
        setActionError("Не удалось изменить время — попробуйте ещё раз");
        return;
      }
      await reloadDayAfterMutation(true);
      onChanged?.();
      emitMascotReaction("save");
    } catch (err) {
      if (isLikelyOfflineError(err)) {
        enqueueFailedPatch(selectedDate, id, { eatenAt });
        setActionError("Время на устройстве — отправим при связи");
        onChanged?.();
        return;
      }
      await reloadDayAfterMutation(true);
      setActionError("Не удалось изменить время — попробуйте ещё раз");
    }
  }

  async function handleMealTypeChange(id: string, mealType: string | null) {
    const before = entries.find((entry) => entry.id === id) ?? null;
    setActionError(null);
    // Optimistic so budget bars update immediately.
    setEntries((prev) =>
      prev.map((entry) =>
        entry.id === id
          ? { ...entry, mealType: mealType as MealEntry["mealType"] }
          : entry,
      ),
    );

    try {
      const response = await fetch(withBasePath(`/api/meals/${id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mealType }),
        cache: "no-store",
      });
      if (!response.ok) {
        await reloadDayAfterMutation(true);
        setActionError("Не удалось сменить приём пищи — попробуйте ещё раз");
        return;
      }
      if (before && before.mealType !== mealType) {
        editUndo.push({ label: "Приём изменён", payload: { kind: "patch", before } });
      }
      await reloadDayAfterMutation(true);
      onChanged?.();
    } catch (err) {
      if (isLikelyOfflineError(err)) {
        const queueId = enqueueFailedPatch(selectedDate, id, { mealType });
        if (before && before.mealType !== mealType) {
          editUndo.push({
            label: "Приём изменён",
            payload: { kind: "patch", before },
            offlineQueueIds: queueId ? [queueId] : [],
          });
        }
        setActionError("Приём пищи на устройстве — отправим при связи");
        onChanged?.();
        return;
      }
      await reloadDayAfterMutation(true);
      setActionError("Не удалось сменить приём пищи — попробуйте ещё раз");
    }
  }

  async function handleDuplicate(id: string) {
    const response = await fetch(withBasePath(`/api/meals/${id}/duplicate`), {
      method: "POST",
      cache: "no-store",
    });
    if (!response.ok) {
      await reloadDayAfterMutation(true);
      return;
    }
    await reloadDayAfterMutation(true);
    onChanged?.();
  }

  function handleImageChange(id: string, imagePath: string | null) {
    setEntries((prev) =>
      prev.map((entry) => (entry.id === id ? { ...entry, imagePath } : entry)),
    );
    if (imagePath) {
      attemptedImageMealIds.current.add(id);
    } else {
      attemptedImageMealIds.current.delete(id);
    }
    onChanged?.();
  }

  async function reloadDayAfterMutation(quiet = true) {
    if (dayRefresh) {
      await dayRefresh(quiet);
      return;
    }
    await loadEntries(quiet);
  }

  async function deleteMealsOnServer(ids: string[]) {
    const results = await Promise.all(
      ids.map(async (id) => {
        const response = await fetch(withBasePath(`/api/meals/${id}`), { method: "DELETE" });
        return { id, ok: response.ok, status: response.status };
      }),
    );
    const failed = results.filter((result) => !result.ok && result.status !== 404);
    if (failed.length > 0) {
      throw new Error("Не удалось удалить запись");
    }
  }

  async function performDelete(ids: string[]) {
    try {
      await deleteMealsOnServer(ids);
    } catch (err) {
      if (isLikelyOfflineError(err)) {
        for (const id of ids) {
          enqueueFailedDelete(selectedDate, id);
        }
        setActionError("Удаление на устройстве — отправим при связи");
        onChanged?.();
        return;
      }
      throw err;
    }
    if (dayRefresh) {
      void dayRefresh(true);
    } else {
      void loadEntries(true);
    }
    onChanged?.();
  }

  function requestDelete(ids: string[], label: string) {
    const snapshot = entries.filter((entry) => ids.includes(entry.id));
    if (snapshot.length === 0) return;

    for (const id of ids) {
      tombstoneMealIdsRef.current.add(id);
    }

    // Same order as the visible feed (sections + filters). Chronological
    // groupMealEntries alone puts a snack undo above breakfast.
    const displayItems = organizeDiaryByMealType(groupMealEntries(entries)).filter((item) => {
      if (mealFilter !== "ALL" && mealTypeForListItem(item) !== mealFilter) return false;
      return matchesDiarySourceFilter(item, sourceFilter, DEFAULT_LOW_CONFIDENCE_THRESHOLD);
    });
    const { removedKey, afterKey } = pendingDeleteAnchor(displayItems, ids);
    const slot: PendingDeleteSlot = {
      key: `del-${ids.slice().sort().join("-")}-${Date.now()}`,
      ids,
      label,
      snapshot,
      afterKey,
      expiresAt: Date.now() + UNDO_DELETE_MS,
    };

    setEntries((prev) => prev.filter((entry) => !ids.includes(entry.id)));
    setTotals((prev) => {
      const next = subtractMealTotals(prev, snapshot);
      onTotalsChange?.(next.calories);
      return next;
    });
    setPendingDeletes((prev) =>
      removedKey ? appendPendingDelete(prev, slot, removedKey) : [...prev, slot],
    );
  }

  async function confirmDelete(slotKey: string) {
    if (confirmingDeleteKeysRef.current.has(slotKey)) return;
    confirmingDeleteKeysRef.current.add(slotKey);

    let slot: PendingDeleteSlot | undefined;
    setPendingDeletes((prev) => {
      slot = prev.find((item) => item.key === slotKey);
      return prev.filter((item) => item.key !== slotKey);
    });
    if (!slot) {
      confirmingDeleteKeysRef.current.delete(slotKey);
      return;
    }

    try {
      await performDelete(slot.ids);
    } catch {
      for (const id of slot.ids) {
        tombstoneMealIdsRef.current.delete(id);
      }
      setEntries((prev) => mergeEntriesAfterUndo(prev, slot!.snapshot));
      setTotals((prev) => {
        const next = addMealTotals(prev, slot!.snapshot);
        onTotalsChange?.(next.calories);
        return next;
      });
      setActionError("Не удалось удалить — запись восстановлена");
    } finally {
      confirmingDeleteKeysRef.current.delete(slotKey);
    }
  }

  function undoDelete(slotKey: string) {
    confirmingDeleteKeysRef.current.delete(slotKey);
    let slot: PendingDeleteSlot | undefined;
    setPendingDeletes((prev) => {
      slot = prev.find((item) => item.key === slotKey);
      return prev.filter((item) => item.key !== slotKey);
    });
    if (!slot) return;
    announce(cancelledMessage());
    for (const id of slot.ids) {
      tombstoneMealIdsRef.current.delete(id);
    }
    setEntries((prev) => mergeEntriesAfterUndo(prev, slot!.snapshot));
    setTotals((prev) => {
      const next = addMealTotals(prev, slot!.snapshot);
      onTotalsChange?.(next.calories);
      return next;
    });
  }

  const [copying, setCopying] = useState(false);
  const [showCopyOptions, setShowCopyOptions] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [yesterdayHasMeals, setYesterdayHasMeals] = useState(false);
  const [yesterdayHasBreakfast, setYesterdayHasBreakfast] = useState(false);
  const [mealFilter, setMealFilter] = useState<"ALL" | MealTypeSection>("ALL");
  const [sourceFilter, setSourceFilter] = useState<DiarySourceFilter>("ALL");
  const [collapsedSections, setCollapsedSections] = useState<Partial<Record<MealTypeSection, boolean>>>({});

  useEffect(() => {
    if (!actionError) return;
    const timer = window.setTimeout(() => setActionError(null), 6000);
    return () => window.clearTimeout(timer);
  }, [actionError]);

  useEffect(() => {
    const empty = !loading && !error && entries.length === 0 && pendingDeletes.length === 0;
    if (!empty) {
      setYesterdayHasMeals(false);
      setYesterdayHasBreakfast(false);
      return;
    }
    const fromDate = shiftDateKey(selectedDate, -1);
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(withBasePath(`/api/meals?date=${fromDate}`), {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) {
          setYesterdayHasMeals(false);
          setYesterdayHasBreakfast(false);
          return;
        }
        const data = (await response.json()) as DayMealsResponse;
        const entries = data.entries ?? [];
        setYesterdayHasMeals(entries.length > 0);
        setYesterdayHasBreakfast(entries.some((entry) => entry.mealType === "BREAKFAST"));
      } catch {
        if (!controller.signal.aborted) {
          const cachedCount = cachedYesterdayMealCount(selectedDate);
          const cachedBreakfast = cachedYesterdayMealCount(selectedDate, "BREAKFAST");
          setYesterdayHasMeals(cachedCount > 0);
          setYesterdayHasBreakfast(cachedBreakfast > 0);
        }
      }
    })();
    return () => controller.abort();
  }, [loading, error, entries.length, pendingDeletes.length, selectedDate]);

  function queueCopyFromCache(mealType?: "BREAKFAST") {
    const entries = copyYesterdayEntriesFromCache(selectedDate, mealType);
    if (entries.length === 0) {
      setCopyError(
        mealType
          ? "Вчерашний завтрак не найден в кэше на устройстве"
          : "Вчерашний день не найден в кэше на устройстве",
      );
      return false;
    }
    // Chunk to stay under POST batch limit.
    const queueIds: string[] = [];
    for (let i = 0; i < entries.length; i += 20) {
      queueIds.push(enqueueFailedSave(selectedDate, { entries: entries.slice(i, i + 20) }));
    }
    editUndo.push({
      label: "Повторили вчера",
      payload: { kind: "copy", ids: [] },
      offlineQueueIds: queueIds.filter(Boolean),
    });
    setCopyError(
      mealType
        ? "Завтрак в очереди на устройстве — отправим при связи"
        : "Вчерашний день в очереди на устройстве — отправим при связи",
    );
    onChanged?.();
    return true;
  }

  async function handleCopyYesterday() {
    setCopying(true);
    setCopyError(null);
    try {
      const fromDate = shiftDateKey(selectedDate, -1);
      const resp = await fetch(withBasePath("/api/meals/copy"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fromDate, toDate: selectedDate }),
      });
      const data = (await resp.json()) as { copied?: number; error?: string; ids?: string[] };
      if (resp.ok) {
        markStarterSignal("repeat_yesterday");
        const ids = Array.isArray(data.ids) ? data.ids : [];
        if (ids.length > 0) {
          editUndo.push({ label: "Повторили вчера", payload: { kind: "copy", ids } });
        }
        await reloadDayAfterMutation(false);
        onChanged?.();
      } else {
        setCopyError(data.error ?? "Не удалось скопировать");
      }
    } catch (err) {
      if (isLikelyOfflineError(err)) {
        queueCopyFromCache();
      } else {
        setCopyError("Не удалось скопировать — проверьте сеть и попробуйте снова");
      }
    } finally {
      setCopying(false);
    }
  }

  async function handleCopyYesterdayBreakfast() {
    setCopying(true);
    setCopyError(null);
    try {
      const fromDate = shiftDateKey(selectedDate, -1);
      const resp = await fetch(withBasePath("/api/meals/copy"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fromDate, toDate: selectedDate, mealType: "BREAKFAST" }),
      });
      const data = (await resp.json()) as { copied?: number; error?: string; ids?: string[] };
      if (resp.ok) {
        markStarterSignal("repeat_yesterday");
        const ids = Array.isArray(data.ids) ? data.ids : [];
        if (ids.length > 0) {
          editUndo.push({ label: "Повторили вчера", payload: { kind: "copy", ids } });
        }
        await reloadDayAfterMutation(false);
        onChanged?.();
      } else {
        setCopyError(data.error ?? "Не удалось скопировать завтрак");
      }
    } catch (err) {
      if (isLikelyOfflineError(err)) {
        queueCopyFromCache("BREAKFAST");
      } else {
        setCopyError("Не удалось скопировать завтрак — проверьте сеть и попробуйте снова");
      }
    } finally {
      setCopying(false);
    }
  }

  async function undoLatestEdit() {
    const ticket = editUndo.undo();
    if (!ticket) return;
    announce(cancelledMessage());
    if (ticket.payload.kind === "copy") {
      if (undoTargetsQueue(ticket)) {
        for (const id of ticket.offlineQueueIds) removeMealDraft(id);
      } else {
        await Promise.all(
          ticket.payload.ids.map((id) =>
            fetch(withBasePath(`/api/meals/${id}`), { method: "DELETE" }),
          ),
        );
      }
      await reloadDayAfterMutation(true);
      onChanged?.();
      return;
    }
    const before = ticket.payload.before;
    if (undoTargetsQueue(ticket)) {
      for (const id of ticket.offlineQueueIds) removeMealDraft(id);
      setEntries((prev) => prev.map((entry) => (entry.id === before.id ? before : entry)));
      return;
    }
    await fetch(withBasePath(`/api/meals/${before.id}`), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        dishName: before.dishName,
        calories: before.calories,
        protein: before.protein,
        fat: before.fat,
        carbs: before.carbs,
        fiber: before.fiber,
        sugar: before.sugar,
        portionGrams: before.portionGrams,
        mealType: before.mealType,
        eatenAt: before.eatenAt,
        date: before.date,
        brand: before.brand,
      }),
    });
    await reloadDayAfterMutation(true);
    onChanged?.();
  }

  async function saveSectionAsSet(section: MealType) {
    const meals = entries
      .filter((entry) => entry.mealType === section)
      .map((entry) => ({
        dishName: entry.dishName,
        calories: entry.calories,
        protein: entry.protein,
        fat: entry.fat,
        carbs: entry.carbs,
        fiber: entry.fiber,
        sugar: entry.sugar,
        portionGrams: entry.portionGrams,
        mealType: entry.mealType,
      }));
    if (meals.length === 0) return;
    const body = buildMealTemplatePayload(meals, section);
    try {
      const resp = await fetch(withBasePath("/api/day-templates"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: MEAL_TYPE_LABELS[section],
          ...body,
        }),
      });
      if (!resp.ok) {
        setActionError("Не удалось сохранить набор");
        return;
      }
      setStatusNote(`Набор «${MEAL_TYPE_LABELS[section]}» сохранён`);
      announce("Набор сохранён");
    } catch {
      setActionError("Не удалось сохранить набор");
    }
  }

  const displayDate = formatDateWords(selectedDate);
  const listItems = useMemo(() => groupMealEntries(entries), [entries]);
  const organizedItems = useMemo(
    () => organizeDiaryByMealType(listItems),
    [listItems],
  );
  const filteredItems = useMemo(() => {
    return organizedItems.filter((item) => {
      if (mealFilter !== "ALL" && mealTypeForListItem(item) !== mealFilter) return false;
      return matchesDiarySourceFilter(item, sourceFilter, DEFAULT_LOW_CONFIDENCE_THRESHOLD);
    });
  }, [organizedItems, mealFilter, sourceFilter]);
  const showMealSections = useMemo(() => diaryHasMealTypes(listItems), [listItems]);
  const sectionCounts = useMemo(() => {
    const counts: Partial<Record<MealTypeSection, number>> = {};
    for (const item of organizedItems) {
      const section = mealTypeForListItem(item);
      counts[section] = (counts[section] ?? 0) + 1;
    }
    return counts;
  }, [organizedItems]);
  const sectionCalories = useMemo(() => {
    const sums: Partial<Record<MealTypeSection, number>> = {};
    for (const item of organizedItems) {
      const section = mealTypeForListItem(item);
      const calories =
        item.kind === "group"
          ? item.totalCalories
          : item.entry.calories;
      sums[section] = (sums[section] ?? 0) + calories;
    }
    return sums;
  }, [organizedItems]);
  const [riseCards, setRiseCards] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setRiseCards(false), 900);
    return () => window.clearTimeout(timer);
  }, []);
  const displayRows = useMemo(
    () => buildDiaryDisplayRows(filteredItems, pendingDeletes),
    [filteredItems, pendingDeletes],
  );

  const eventsByIndex = useMemo(() => {
    if (!dayEvents?.length || mealFilter !== "ALL" || sourceFilter !== "ALL") return null;
    return placeDayEvents(
      displayRows.map((row) => (row.kind === "undo" ? null : mealItemTimeMs(row.item))),
      dayEvents,
    );
  }, [dayEvents, displayRows, mealFilter, sourceFilter]);

  const confirmDeleteRef = useRef(confirmDelete);
  confirmDeleteRef.current = confirmDelete;
  const pendingDeletesRef = useRef(pendingDeletes);
  pendingDeletesRef.current = pendingDeletes;

  useEffect(() => {
    if (pendingDeletes.length === 0) return;

    const now = Date.now();
    for (const slot of pendingDeletesRef.current) {
      if (slot.expiresAt <= now) void confirmDeleteRef.current(slot.key);
    }
    const next = nextUndoDeadline(pendingDeletesRef.current, Date.now());
    if (next == null) return;
    const timer = window.setTimeout(() => {
      const due = Date.now();
      for (const slot of pendingDeletesRef.current) {
        if (slot.expiresAt <= due) void confirmDeleteRef.current(slot.key);
      }
    }, Math.max(0, next - Date.now()));
    return () => window.clearTimeout(timer);
  }, [pendingDeletes]);

  const normSplit = formatTrainingNormSplit(
    daySummary.trainingDay,
    daySummary.comparison?.calories.target,
  );

  return (
    <section
      className={
        sceneFeed
          ? "ration-meal-feed"
          : `card ${compact ? "p-3 md:p-4" : "p-6"}`
      }
    >
      <div className={`flex flex-col ${compact || sceneFeed ? "gap-3" : "gap-5"}`}>
        <div
          className={
            sceneFeed
              ? "ration-diary-toolbar flex flex-wrap items-baseline gap-x-3 gap-y-1"
              : "flex flex-wrap items-end justify-between gap-2"
          }
        >
          {!compact && !sceneFeed ? (
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold">Дневник питания</h2>
                <DiarySticker />
              </div>
              <p className="mt-1 text-sm text-[var(--muted)]">{displayDate}</p>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <h2
                className={
                  sceneFeed
                    ? "font-display text-[0.95rem] font-semibold tracking-tight text-[var(--foreground)]"
                    : "text-base font-bold"
                }
              >
                {sceneFeed ? "Лента дня" : "Дневник питания"}
              </h2>
              <DiarySticker />
            </div>
          )}
          {sceneFeed ? (
            <div
              className={`basis-full${riseCards ? " cv-anim-fade-up" : ""}`}
              style={riseCards ? { animationDelay: "40ms" } : undefined}
            >
              <DayMacroSummary
                calories={totals.calories}
                protein={totals.protein}
                fat={totals.fat}
                carbs={totals.carbs}
                target={daySummary.comparison?.calories.target ?? null}
              />
              {normSplit ? <p className="mt-1 text-xs font-medium text-[var(--muted)]">{normSplit}</p> : null}
            </div>
          ) : null}
          {daySummary.trainingDay?.label ? (
            <p className="training-day-note training-day-note--inline basis-full" role="status">
              {daySummary.trainingDay.label}
            </p>
          ) : null}
          {/* Scene feed: one flow — Дневник → Фильтры → Клетч./Сахар (no justify-between). */}
          {sceneFeed && !loading && !error && entries.length > 0 ? (
            <button
              type="button"
              className="ration-diary-filters text-xs font-semibold text-[var(--accent-ink)] underline-offset-2 hover:underline"
              onClick={() => setShowFeedFilters((v) => !v)}
              aria-expanded={showFeedFilters}
            >
              {showFeedFilters
                ? "Скрыть фильтры"
                : mealFilter !== "ALL" || sourceFilter !== "ALL"
                  ? "Фильтры · активны"
                  : "Фильтры"}
            </button>
          ) : null}
          {!sceneFeed && streakDays >= 2 ? (
            <div className="flex items-center gap-1 rounded-xl bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-700">
              <FlameIcon className="h-4 w-4 text-amber-600" />
              <span>{streakDays} {pluralDays(streakDays)}</span>
            </div>
          ) : null}

          {!compact ? (
            <div className="rounded-2xl bg-[var(--accent)] px-4 py-3 text-white">
              <div className="text-[length:var(--type-caption-size)] uppercase tracking-wide text-[var(--on-ink)]">Итого за день</div>
              <div className="text-2xl font-bold">
                <QuietKcal
                  kcal={totals.calories}
                  target={daySummary.comparison?.calories.target ?? null}
                  className="text-[var(--on-ink)]"
                />
              </div>
              <div className="text-[length:var(--type-caption-size)] text-[var(--on-ink)]">
                {hideNumbers && !showDayNumbers ? (
                  <button
                    type="button"
                    className="min-h-11 font-semibold text-[var(--on-ink)]"
                    aria-label={`Белки ${totals.protein}, жиры ${totals.fat}, углеводы ${totals.carbs}`}
                    onClick={() => setShowDayNumbers(true)}
                  >
                    БЖУ
                  </button>
                ) : (
                  <>Б {totals.protein} · Ж {totals.fat} · У {totals.carbs}</>
                )}
              </div>
              {(totals.fiber > 0 || totals.sugar > 0) ? (
                <div className="mt-0.5 text-[length:var(--type-caption-size)] text-[var(--on-ink)]/90">
                  {totals.fiber > 0 ? `Клетч. ${totals.fiber}` : null}
                  {totals.fiber > 0 && totals.sugar > 0 ? " · " : null}
                  {totals.sugar > 0 ? `Сахар ${totals.sugar}` : null}
                </div>
              ) : null}
            </div>
          ) : (totals.fiber > 0 || totals.sugar > 0) ? (
            <p className="text-xs font-medium text-[var(--muted-strong)]">
              {totals.fiber > 0
                ? daySummary.comparison?.fiber && daySummary.comparison.fiber.target > 0
                  ? `клетчатка ${Math.round(daySummary.comparison.fiber.actual)} из ${Math.round(daySummary.comparison.fiber.target)} г`
                  : `клетчатка ${totals.fiber} г`
                : null}
              {totals.fiber > 0 && totals.sugar > 0 ? " · " : null}
              {totals.sugar > 0
                ? daySummary.comparison?.sugar && daySummary.comparison.sugar.target > 0
                  ? `сахар ${Math.round(daySummary.comparison.sugar.actual)} из ${Math.round(daySummary.comparison.sugar.target)} г`
                  : `сахар ${totals.sugar} г`
                : null}
            </p>
          ) : null}
        </div>

        {daySummary.comparison && daySummary.calorieTone && daySummary.weightKg != null ? (
          <div className={`flex flex-col gap-3 ${sceneFeed ? "order-last" : ""}`}>
            {compact || sceneFeed ? (
              <button
                type="button"
                className="link-accent self-start text-sm underline-offset-2 hover:underline"
                onClick={toggleNormDetails}
              >
                {showNormDetails ? "Скрыть норму и бюджет" : "Норма и бюджет по приёмам"}
              </button>
            ) : null}
            {(!compact && !sceneFeed) || showNormDetails ? (
              <>
                <DietTargets
                  comparison={daySummary.comparison}
                  calorieTone={daySummary.calorieTone}
                  weightKg={daySummary.weightKg}
                  dietLabel={daySummary.dietLabel}
                  sex={daySummary.sex}
                  calorieExplanation={daySummary.calorieExplanation}
                  trainingDay={daySummary.trainingDay}
                />
                {daySummary.comparison.calories.target > 0 ? (() => {
                  const target = daySummary.comparison!.calories.target;
                  const budgets = [
                    { label: "Завтрак", pct: 0.25 },
                    { label: "Обед", pct: 0.35 },
                    { label: "Ужин", pct: 0.30 },
                    { label: "Перекус", pct: 0.10 },
                  ];
                  const eaten = Object.fromEntries(
                    (["BREAKFAST","LUNCH","DINNER","SNACK"] as const).map((type, i) => [
                      budgets[i]!.label,
                      entries.filter((e) => e.mealType === type).reduce((s, e) => s + e.calories, 0),
                    ])
                  );
                  const hasTypes = entries.some((e) => e.mealType);
                  if (!hasTypes) return null;
                  return (
                    <div className="rounded-xl border border-[var(--border-quiet)] bg-[var(--surface-mist)] p-3">
                      <p className="mb-2 text-xs font-semibold text-[var(--muted-strong)]">Бюджет по приёмам</p>
                      <div className="grid gap-1.5 sm:grid-cols-2">
                        {budgets.map((b) => {
                          const alloc = Math.round(target * b.pct);
                          const used = eaten[b.label] ?? 0;
                          const pct = Math.min(100, Math.round((used / alloc) * 100));
                          const over = used > alloc;
                          return (
                            <div key={b.label} className="flex flex-col gap-0.5">
                              <div className="flex justify-between text-[length:var(--type-caption-size)]">
                                <span className="font-medium text-[var(--muted-strong)]">{b.label}</span>
                                <span className={over ? "text-rose-600" : "text-[var(--muted)]"}>{used}/{alloc}</span>
                              </div>
                              <div className="h-1.5 overflow-hidden rounded-full bg-[var(--accent-soft)]">
                                <div className={`h-1.5 rounded-full transition-all duration-500 ${over ? "bg-rose-500" : "bg-[var(--accent)]"}`} style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })() : null}
              </>
            ) : null}
          </div>
        ) : !compact ? (
          <p className="rounded-2xl bg-[var(--surface-mist)] px-4 py-3 text-sm text-[var(--muted)]">
            Чтобы увидеть рекомендуемый рацион и дефицит/профицит, укажите вес и выберите цель.
          </p>
        ) : null}

        {loading ? (
          <div className="flex flex-col gap-2" aria-busy="true" aria-label="Загрузка дневника">
            <div className="skeleton-line h-12 w-full rounded-2xl" />
            <div className="skeleton-line h-12 w-full rounded-2xl" />
            <div className="skeleton-line h-12 w-5/6 rounded-2xl" />
          </div>
        ) : null}
        {error ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm text-red-600">{error}</p>
            <button
              type="button"
              className="text-sm font-semibold text-[var(--accent)] underline-offset-2 hover:underline"
              disabled={loading}
              onClick={() => {
                if (dayRefresh) {
                  void dayRefresh();
                } else {
                  void loadEntries();
                }
              }}
            >
              Обновить
            </button>
          </div>
        ) : null}

        {actionError ? (
          <p className="text-sm text-red-600" role="alert">
            {actionError}
          </p>
        ) : null}
        {statusNote ? <p className="text-sm text-[var(--muted)]">{statusNote}</p> : null}
        {editUndo.ticket ? (
          <div className="undo-toast flex min-h-11 items-center justify-between gap-2 rounded-2xl bg-[var(--accent-ink)] px-3 py-2 text-sm text-white">
            <span>{editUndo.ticket.label}</span>
            <button type="button" className="min-h-11 rounded-lg bg-white/20 px-3 text-xs font-semibold" onClick={() => void undoLatestEdit()}>
              Отменить
            </button>
          </div>
        ) : null}

        {!loading &&
        !error &&
        entries.length === 0 &&
        pendingDeletes.length === 0 &&
        !(sceneFeed && plannedSlots?.length) ? (
          <DailyLogEmpty
            sceneFeed={sceneFeed}
            mealFilter={mealFilter}
            onAddFood={onAddFood}
            onAddFoodText={onAddFoodText}
            yesterdayHasMeals={yesterdayHasMeals}
            yesterdayHasBreakfast={yesterdayHasBreakfast}
            showCopyOptions={showCopyOptions}
            onToggleCopyOptions={() => setShowCopyOptions((v) => !v)}
            copying={copying}
            copyError={copyError}
            onCopyYesterdayBreakfast={() => void handleCopyYesterdayBreakfast()}
            onCopyYesterday={() => void handleCopyYesterday()}
            emptyMode={emptyDayMode({
              totalMealEntries: day?.data?.streak?.daysLoggedTotal ?? null,
              yesterdayHasMeals: yesterdayHasMeals || yesterdayHasBreakfast,
            })}
            onNewbieFood={(query) => requestOpenFoodText(query)}
          />
        ) : null}

        {!loading && !error && entries.length > 0 ? (
          <div className="flex flex-col gap-2">
            {!sceneFeed || showFeedFilters ? (
          <div className="flex flex-wrap gap-1.5" role="toolbar" aria-label="Фильтр приёмов пищи">
            <button
              type="button"
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                mealFilter === "ALL"
                  ? "bg-[var(--accent)] text-white"
                  : "bg-[var(--accent-soft)] text-[var(--muted-strong)] hover:bg-[var(--surface-mist)]"
              }`}
              onClick={() => setMealFilter("ALL")}
            >
              Все
            </button>
            {MEAL_TYPE_SECTION_ORDER.map((type) => {
              const count = sectionCounts[type] ?? 0;
              if (count === 0) return null;
              return (
                <button
                  key={type}
                  type="button"
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                    mealFilter === type
                      ? "bg-[var(--accent)] text-white"
                      : "bg-[var(--accent-soft)] text-[var(--muted-strong)] hover:bg-[var(--surface-mist)]"
                  }`}
                  onClick={() => setMealFilter(type)}
                >
                  {sectionLabel(type)}
                  <span className="ml-1 opacity-70">{count}</span>
                </button>
              );
            })}
            <span className="mx-0.5 h-4 w-px bg-[var(--accent-soft)]" aria-hidden />
            {(
              [
                ["PHOTO", "С фото"],
                ["TEXT", "Текстом"],
                ["LOW_CONFIDENCE", "Низкая уверенность"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                  sourceFilter === value
                    ? "bg-amber-700 text-white"
                    : "bg-[var(--accent-soft)] text-[var(--muted-strong)] hover:bg-[var(--surface-mist)]"
                }`}
                onClick={() => setSourceFilter((prev) => (prev === value ? "ALL" : value))}
                aria-pressed={sourceFilter === value}
              >
                {label}
              </button>
            ))}
          </div>
            ) : null}
          </div>
        ) : null}

        <div className={sceneFeed ? "feed-tl" : `flex flex-col ${compact ? "gap-2" : "gap-3"}`}>
          {!loading &&
          !error &&
          entries.length > 0 &&
          displayRows.length === 0 &&
          (mealFilter !== "ALL" || sourceFilter !== "ALL") ? (
            <div className="scene-empty">
              <p className="scene-empty__title">Нет записей по этому фильтру</p>
              <button
                type="button"
                className="btn btn-on-tint text-sm text-[var(--accent-ink)]"
                onClick={() => {
                  setMealFilter("ALL");
                  setSourceFilter("ALL");
                }}
              >
                Сбросить фильтр
              </button>
            </div>
          ) : null}
          {(() => {
            let lastSection: MealTypeSection | null = null;
            const eventsBefore = (idx: number) =>
              eventsByIndex?.get(idx)?.map((ev) => <DayEventRow key={ev.key} event={ev} timezone={timezone} />) ?? null;
            return displayRows.map((row, rowIndex) => {
              if (row.kind === "undo") {
                const slotKey = row.pending.key;
                return (
                  <Fragment key={slotKey}>
                    {eventsBefore(rowIndex)}
                    <UndoToast
                      message={row.pending.label}
                      onUndo={() => undoDelete(slotKey)}
                    />
                  </Fragment>
                );
              }

              const item = row.item;
              const section = showMealSections ? mealTypeForListItem(item) : null;
              const showHeader = section != null && section !== lastSection;
              if (showHeader && section != null) {
                lastSection = section;
              }
              const sectionCollapsed =
                section != null && Boolean(collapsedSections[section]) && mealFilter === "ALL";
              if (sectionCollapsed && !showHeader) {
                return <Fragment key={mealListItemKey(item)}>{eventsBefore(rowIndex)}</Fragment>;
              }

              const rowBody = (
                <div
                  className={`flex flex-col gap-2${riseCards ? " cv-anim-fade-up" : ""}`}
                  style={riseCards ? { animationDelay: `${Math.min(rowIndex, 8) * 40}ms` } : undefined}
                >
                  {showHeader && section != null ? (
                    <MealSectionHeader
                      section={section}
                      count={sectionCounts[section]}
                      calories={sectionCalories[section]}
                      collapsed={Boolean(collapsedSections[section])}
                      onSaveSet={
                        section !== "UNTAGGED" && (sectionCounts[section] ?? 0) > 0
                          ? () => void saveSectionAsSet(section as MealType)
                          : undefined
                      }
                      onToggle={
                        mealFilter === "ALL"
                          ? () =>
                              setCollapsedSections((prev) => ({
                                ...prev,
                                [section]: !prev[section],
                              }))
                          : undefined
                      }
                    />
                  ) : null}
                  {sectionCollapsed ? null : (
                  <MealListRow
                    item={item}
                    timezone={timezone}
                    hungerPromptId={hungerPromptId}
                    userAllergens={userAllergens}
                    onDelete={(id) => {
                      const label = item.kind === "single"
                        ? decodeHtmlEntities(item.entry.dishName)
                        : decodeHtmlEntities(entries.find((e) => e.id === id)?.dishName ?? "блюдо");
                      requestDelete([id], label);
                    }}
                    onEdit={handleEdit}
                    onMealTypeChange={handleMealTypeChange}
                    onEatenAtChange={handleEatenAtChange}
                    onDuplicate={(id) => handleDuplicate(id)}
                    onImageChange={handleImageChange}
                    onDeleteGroup={(ids) => {
                      const label = item.kind === "group"
                        ? `${item.entries.length} блюда с одного фото`
                        : "блюда";
                      requestDelete(ids, label);
                    }}
                  />
                  )}
                </div>
              );
              return (
                <Fragment key={mealListItemKey(item)}>
                  {eventsBefore(rowIndex)}
                  {sceneFeed ? (
                    <FeedTimelineItem time={feedTimeLabel(mealItemTimeMs(item), timezone)} dot="meal">
                      {rowBody}
                    </FeedTimelineItem>
                  ) : (
                    rowBody
                  )}
                </Fragment>
              );
            });
          })()}
          {eventsByIndex?.get(displayRows.length)?.map((ev) => (
            <DayEventRow key={ev.key} event={ev} timezone={timezone} />
          ))}
          {sceneFeed && !loading && !error && mealFilter === "ALL" && sourceFilter === "ALL"
            ? plannedSlots?.map((slot) => (
                <PlannedSlotRow
                  key={slot.key}
                  slot={slot}
                  extra={
                    slot.action.kind === "meal" &&
                    slot.action.mealType === "BREAKFAST" &&
                    yesterdayHasBreakfast &&
                    !copying
                      ? { label: "Как вчера", onClick: () => void handleCopyYesterdayBreakfast() }
                      : null
                  }
                />
              ))
            : null}
        </div>
      </div>
    </section>
  );
}
