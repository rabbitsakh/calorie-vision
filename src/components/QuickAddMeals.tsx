"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AllergenHint } from "@/components/AllergenHint";
import { parseAllergensJson, type AllergenId } from "@/lib/allergens";
import { isLikelyOfflineError, shouldQueueMealSave } from "@/lib/connectivity";
import { enqueueFailedSave } from "@/lib/meal-draft-queue";
import {
  cachedYesterdayMealCount,
  copyYesterdayEntriesFromCache,
} from "@/lib/copy-yesterday-from-cache";
import { trackFirstMealSaveGoal, trackMealSavedGoal } from "@/lib/metrika-funnel";
import { withBasePath } from "@/lib/paths";
import { hidePanelToday, isPanelHiddenToday, showPanelToday } from "@/lib/panel-visibility";
import type { SaveMealInput } from "@/lib/save-meal";
import { clientRequestIdForAttempt, finishClientRequestAttempt } from "@/lib/meal-request-id";
import { FOOD_ADD_LONG_PRESS_MS } from "@/lib/food-add-modes";
import { filterFoodsByName, sortRecentFoods } from "@/lib/my-food";
import { buildQuickMealLogExtras } from "@/lib/quick-meal-log";
import { useTimezone } from "@/lib/use-timezone";
import { MEAL_TYPE_LABELS, type MealType } from "@/types";

const PANEL_ID = "quick-add";
const QUICK_ADD_CACHE_KEY = "cv-quick-add-cache-v1";

type QuickAddItem = {
  dishName: string;
  calories: number;
  protein: number | null;
  fat: number | null;
  carbs: number | null;
  fiber: number | null;
  sugar: number | null;
  portionGrams: number | null;
  mealType: string | null;
  count: number;
  why: string;
  lastEatenAt?: string | null;
};

type QuickAddResponse = {
  suggestions: QuickAddItem[];
  mealTypeLabel: string;
  yesterdayDate: string;
  yesterdayCount: number;
  yesterdayByMealType?: Record<MealType, number>;
  today: string;
};

type QuickAddMealsProps = {
  selectedDate: string;
  refreshKey: number;
  onSaved: () => void;
  /** Inside QuickAddAgain — no outer chrome / hide chip. */
  embedded?: boolean;
  nameQuery?: string;
  /** Один тап пишет в приём по текущему времени. */
  intoCurrentMeal?: boolean;
};

const SLOT_ORDER: MealType[] = ["BREAKFAST", "LUNCH", "DINNER", "SNACK"];

function readQuickAddCache(): QuickAddResponse | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(QUICK_ADD_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as QuickAddResponse;
    if (!parsed || !Array.isArray(parsed.suggestions)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeQuickAddCache(payload: QuickAddResponse): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(QUICK_ADD_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // quota / private mode
  }
}

export function QuickAddMeals({
  selectedDate,
  refreshKey,
  onSaved,
  embedded = false,
  nameQuery = "",
  intoCurrentMeal = false,
}: QuickAddMealsProps) {
  const timezone = useTimezone();
  const [data, setData] = useState<QuickAddResponse | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [copying, setCopying] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [addNotice, setAddNotice] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  const [userAllergens, setUserAllergens] = useState<AllergenId[]>([]);
  const [optionsItem, setOptionsItem] = useState<QuickAddItem | null>(null);
  const [optionMeal, setOptionMeal] = useState<MealType | "">("");
  const [optionGrams, setOptionGrams] = useState("");
  const skipClickRef = useRef(false);

  useEffect(() => {
    setHidden(isPanelHiddenToday(PANEL_ID, selectedDate));
  }, [selectedDate]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const resp = await fetch(withBasePath("/api/account"));
        if (!resp.ok) return;
        const json = (await resp.json()) as { allergens?: unknown };
        if (!cancelled) setUserAllergens(parseAllergensJson(json.allergens));
      } catch {
        // non-critical
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const load = useCallback(async () => {
    try {
      const resp = await fetch(withBasePath("/api/meals/quick-add"));
      if (!resp.ok) {
        const cached = readQuickAddCache();
        if (cached) {
          setData(cached);
          setFromCache(true);
        }
        return;
      }
      const payload = (await resp.json()) as QuickAddResponse;
      writeQuickAddCache(payload);
      setData(payload);
      setFromCache(false);
    } catch {
      const cached = readQuickAddCache();
      if (cached) {
        setData(cached);
        setFromCache(true);
      }
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  async function addMeal(
    item: QuickAddItem,
    overrides?: { mealType?: string | null; portionGrams?: number | null },
  ) {
    setAdding(item.dishName);
    setAddNotice(null);
    const extras = intoCurrentMeal ? buildQuickMealLogExtras(selectedDate, timezone) : null;
    const attempt = `quick-add:${selectedDate}:${item.dishName}:${item.calories}`;
    const body: SaveMealInput = {
      date: selectedDate,
      dishName: item.dishName,
      calories: item.calories,
      protein: item.protein ?? undefined,
      fat: item.fat ?? undefined,
      carbs: item.carbs ?? undefined,
      fiber: item.fiber ?? undefined,
      sugar: item.sugar ?? undefined,
      portionGrams: overrides?.portionGrams ?? item.portionGrams ?? undefined,
      mealType: overrides?.mealType ?? extras?.mealType ?? item.mealType ?? undefined,
      eatenAt: extras?.eatenAt,
      clientRequestId: clientRequestIdForAttempt(attempt),
    };
    try {
      const resp = await fetch(withBasePath("/api/meals"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (resp.ok) {
        finishClientRequestAttempt(attempt);
        trackFirstMealSaveGoal();
        trackMealSavedGoal();
        setOptionsItem(null);
        onSaved();
        return;
      }
      if (shouldQueueMealSave(resp.status, null)) {
        enqueueFailedSave(selectedDate, body);
        setAddNotice("Не удалось отправить — сохранение в очереди на устройстве");
        onSaved();
      }
    } catch (err) {
      if (shouldQueueMealSave(null, err)) {
        enqueueFailedSave(selectedDate, body);
        setAddNotice("Не удалось отправить — сохранение в очереди на устройстве");
        onSaved();
      }
    } finally {
      setAdding(null);
    }
  }

  async function copyYesterday(mealType?: MealType) {
    if (!data?.yesterdayDate && cachedYesterdayMealCount(selectedDate, mealType) === 0) return;
    setCopying(mealType ?? "all");
    setCopyError(null);
    try {
      const resp = await fetch(withBasePath("/api/meals/copy"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromDate: data?.yesterdayDate ?? selectedDate,
          toDate: selectedDate,
          ...(mealType ? { mealType } : {}),
        }),
      });
      const payload = (await resp.json()) as { error?: string };
      if (resp.ok) {
        trackFirstMealSaveGoal();
        trackMealSavedGoal();
        onSaved();
      } else {
        setCopyError(payload.error ?? "Не удалось скопировать");
      }
    } catch (err) {
      if (isLikelyOfflineError(err)) {
        const entries = copyYesterdayEntriesFromCache(selectedDate, mealType);
        if (entries.length === 0) {
          setCopyError("Вчерашний день не найден в кэше на устройстве");
        } else {
          for (let i = 0; i < entries.length; i += 20) {
            enqueueFailedSave(selectedDate, { entries: entries.slice(i, i + 20) });
          }
          setCopyError("Скопировано в очередь на устройстве — отправим при связи");
          onSaved();
        }
      } else {
        setCopyError("Нет сети — копирование недоступно офлайн");
      }
    } finally {
      setCopying(null);
    }
  }

  if (!data) return null;

  const cachedCount = cachedYesterdayMealCount(selectedDate);
  const bySlot = data.yesterdayByMealType ?? {
    BREAKFAST: 0,
    LUNCH: 0,
    DINNER: 0,
    SNACK: 0,
  };
  const slotChips = SLOT_ORDER.filter((type) => (bySlot[type] ?? 0) > 0 || cachedYesterdayMealCount(selectedDate, type) > 0);
  const showCopy = (data.yesterdayCount > 0 || cachedCount > 0) && !nameQuery.trim();
  const visibleSuggestions = sortRecentFoods(
    filterFoodsByName(
      data.suggestions.map((item) => ({ ...item, eatenAt: item.lastEatenAt ?? null })),
      nameQuery,
    ),
  );
  const showSuggestions = visibleSuggestions.length > 0;
  if (!showCopy && !showSuggestions && !nameQuery.trim()) return null;

  if (hidden && !embedded) {
    return (
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 rounded-2xl border border-dashed border-[var(--accent)]/25 px-4 py-2.5 text-sm text-[var(--accent-ink)] hover:border-[var(--accent)]/40"
        onClick={() => {
          showPanelToday(PANEL_ID, selectedDate);
          setHidden(false);
        }}
      >
        <span>Быстрое добавление{showSuggestions ? ` — ${data.mealTypeLabel}` : ""}</span>
        <span className="text-xs">Показать</span>
      </button>
    );
  }

  const busy = adding !== null || copying !== null;

  return (
    <div className={embedded ? "" : "rounded-2xl border border-[var(--border-quiet)] bg-[var(--accent-soft)]/40 p-4"}>
      {!embedded ? (
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <p className="font-semibold text-[var(--accent-ink)]">Быстрое добавление</p>
          <p className="text-xs text-[var(--muted-strong)]">
            {fromCache
              ? "Офлайн: показываем последние предложения с устройства"
              : showSuggestions
                ? `Ваши частые блюда на ${data.mealTypeLabel}`
                : "Повторите вчерашний рацион одним нажатием"}
          </p>
        </div>
        <button
          type="button"
          className="btn-quiet text-xs text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]"
          onClick={() => {
            hidePanelToday(PANEL_ID, selectedDate);
            setHidden(true);
          }}
        >
          Скрыть
        </button>
      </div>
      ) : (
        <p className="mb-3 text-xs text-[var(--muted)]">
          {fromCache
            ? "Офлайн: последние предложения"
            : showSuggestions
              ? `Частые блюда на ${data.mealTypeLabel}`
              : "Повторите вчерашний рацион"}
        </p>
      )}

      {showCopy ? (
        <div className="mb-3 flex flex-col gap-2">
          <button
            type="button"
            disabled={busy}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--border-quiet)] bg-[var(--surface-mist)]/70 px-3 py-2.5 text-left transition-colors hover:border-[var(--accent)]/35 hover:bg-[var(--accent-soft)] disabled:opacity-60"
            onClick={() => void copyYesterday()}
          >
            <div className="min-w-0 flex-1">
              <p className="font-medium text-[var(--foreground)]">Как вчера</p>
              <p className="text-xs text-[var(--muted)]">
                Скопировать все записи ({data.yesterdayCount})
              </p>
            </div>
            <span className="shrink-0 text-sm font-semibold text-[var(--accent-ink)]">
              {copying === "all" ? "Копируем…" : "Повторить"}
            </span>
          </button>

          {slotChips.length > 0 ? (
            <div>
              <p className="mb-1.5 text-xs font-semibold text-[var(--muted)]">Или по приёму пищи</p>
              <div className="flex flex-wrap gap-1.5">
                {slotChips.map((type) => (
                  <button
                    key={type}
                    type="button"
                    disabled={busy}
                    className="rounded-full bg-[var(--surface-mist)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-ink)] ring-1 ring-[var(--border-quiet)] transition-colors hover:bg-[var(--accent-soft)] disabled:opacity-60"
                    onClick={() => void copyYesterday(type)}
                  >
                    {copying === type
                      ? "…"
                      : `${MEAL_TYPE_LABELS[type]} (${bySlot[type]})`}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {copyError ? <p className="mb-2 text-xs text-red-600">{copyError}</p> : null}
      {addNotice ? <p className="mb-2 text-xs text-amber-800">{addNotice}</p> : null}

      {nameQuery.trim() && visibleSuggestions.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">В недавнем ничего не нашлось</p>
      ) : null}

      {showSuggestions ? (
        <div className="flex flex-col gap-2">
          {visibleSuggestions.map((item) => (
            <div key={item.dishName} className="flex items-stretch gap-2">
              <button
                type="button"
                disabled={busy}
                className="flex min-h-11 flex-1 items-center justify-between gap-3 rounded-xl border border-[var(--border-quiet)] bg-[var(--surface-mist)]/70 px-3.5 py-3 text-left transition-colors hover:border-[var(--accent)]/35 hover:bg-[var(--accent-soft)] disabled:opacity-60"
                onPointerDown={() => {
                  skipClickRef.current = false;
                  window.setTimeout(() => {
                    if (skipClickRef.current) return;
                  }, FOOD_ADD_LONG_PRESS_MS);
                  const timer = window.setTimeout(() => {
                    skipClickRef.current = true;
                    setOptionsItem(item);
                    setOptionMeal((item.mealType as MealType) || "");
                    setOptionGrams(item.portionGrams ? String(item.portionGrams) : "");
                  }, FOOD_ADD_LONG_PRESS_MS);
                  const clear = () => window.clearTimeout(timer);
                  window.addEventListener("pointerup", clear, { once: true });
                  window.addEventListener("pointercancel", clear, { once: true });
                }}
                onClick={() => {
                  if (skipClickRef.current) {
                    skipClickRef.current = false;
                    return;
                  }
                  void addMeal(item);
                }}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-semibold text-[var(--foreground)]">{item.dishName}</p>
                  <AllergenHint text={item.dishName} allergens={userAllergens} />
                  <p className="text-xs text-[var(--muted)]">{item.why}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-base font-bold tabular-nums text-[var(--accent-ink)]">{item.calories} ккал</p>
                  {adding === item.dishName ? (
                    <span className="text-xs text-[var(--accent)]">Добавляем…</span>
                  ) : (
                    <span className="text-xs text-[var(--accent)]">+ Добавить</span>
                  )}
                </div>
              </button>
              <button
                type="button"
                className="min-h-11 min-w-11 rounded-xl border border-[var(--border-quiet)] text-lg text-[var(--muted-strong)]"
                aria-label={`Приём и порция: ${item.dishName}`}
                disabled={busy}
                onClick={() => {
                  setOptionsItem(item);
                  setOptionMeal((item.mealType as MealType) || "");
                  setOptionGrams(item.portionGrams ? String(item.portionGrams) : "");
                }}
              >
                …
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {optionsItem ? (
        <div className="mt-3 flex flex-col gap-2 rounded-xl bg-[var(--surface-mist)] p-3">
          <p className="text-sm font-semibold text-[var(--foreground)]">{optionsItem.dishName}</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Приём пищи">
            {SLOT_ORDER.map((type) => (
              <button
                key={type}
                type="button"
                className={`min-h-11 rounded-full px-3 text-sm font-semibold ${
                  optionMeal === type
                    ? "bg-[var(--accent-fill)] text-[var(--on-accent)]"
                    : "bg-[var(--card)] text-[var(--foreground)]"
                }`}
                onClick={() => setOptionMeal(type)}
              >
                {MEAL_TYPE_LABELS[type]}
              </button>
            ))}
          </div>
          <label className="text-xs text-[var(--muted)]">
            Порция, г
            <input
              className="mt-1 w-full rounded-xl border border-[var(--border-quiet)] bg-[var(--card)] px-3 py-2 text-base tabular-nums text-[var(--foreground)]"
              inputMode="decimal"
              value={optionGrams}
              onChange={(event) => setOptionGrams(event.target.value)}
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              className="min-h-11 flex-1 rounded-xl bg-[var(--accent-fill)] text-sm font-semibold text-[var(--on-accent)]"
              onClick={() => {
                const grams = Number(optionGrams.replace(",", "."));
                void addMeal(optionsItem, {
                  mealType: optionMeal || null,
                  portionGrams: Number.isFinite(grams) && grams > 0 ? grams : optionsItem.portionGrams,
                });
              }}
            >
              Добавить
            </button>
            <button
              type="button"
              className="min-h-11 rounded-xl px-3 text-sm text-[var(--muted)]"
              onClick={() => setOptionsItem(null)}
            >
              Закрыть
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
