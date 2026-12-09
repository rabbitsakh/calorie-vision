"use client";
import { friendlyError } from "@/lib/read-api-json";

import { useCallback, useEffect, useState } from "react";
import { AllergenHint } from "@/components/AllergenHint";
import { SceneSkeleton } from "@/components/SceneSkeleton";
import { RecipeBuilder } from "@/components/RecipeBuilder";
import { parseAllergensJson, type AllergenId } from "@/lib/allergens";
import { shouldQueueMealSave } from "@/lib/connectivity";
import { enqueueFailedSave } from "@/lib/meal-draft-queue";
import { trackFirstMealSaveGoal, trackMealSavedGoal } from "@/lib/metrika-funnel";
import { scaleNutritionByPortion } from "@/lib/nutrition";
import { withBasePath } from "@/lib/paths";
import { hidePanelToday, isPanelHiddenToday, showPanelToday } from "@/lib/panel-visibility";
import { parseCustomFoodsCsv } from "@/lib/custom-foods-csv";
import { caloriesFromField, macroFromField } from "@/lib/known-calories";
import { buildQuickMealLogExtras } from "@/lib/quick-meal-log";
import { useTimezone } from "@/lib/use-timezone";
import type { SaveMealInput } from "@/lib/save-meal";
import { clientRequestIdForAttempt, finishClientRequestAttempt } from "@/lib/meal-request-id";
import { filterFoodsByName } from "@/lib/my-food";
import { MEAL_TYPE_LABELS, type MealType } from "@/types";

const PANEL_ID = "favorites";
const FAVORITES_CACHE_KEY = "cv-favorites-cache-v1";

type CustomFood = {
  id: string;
  name: string;
  calories: number;
  protein: number | null;
  fat: number | null;
  carbs: number | null;
  fiber: number | null;
  sugar: number | null;
  portionGrams: number | null;
  useCount: number;
};

type FavoriteFoodsProps = {
  selectedDate: string;
  onSaved: () => void;
  embedded?: boolean;
  nameQuery?: string;
  /** Один тап пишет порцию как есть. «…» — приём и граммы. */
  quickAdd?: boolean;
};

function TrashIcon() {
  return (
    <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M3 6h18" strokeLinecap="round" /><path d="M8 6V4h8v2" />
      <path d="M19 6l-1 14H6L5 6" /><path d="M10 11v6" strokeLinecap="round" /><path d="M14 11v6" strokeLinecap="round" />
    </svg>
  );
}

function EditIcon() {
  return (
    <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 20h9" strokeLinecap="round" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" strokeLinejoin="round" />
    </svg>
  );
}


function readFavoritesCache(): CustomFood[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(FAVORITES_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomFood =>
        item != null &&
        typeof item === "object" &&
        typeof (item as CustomFood).id === "string" &&
        typeof (item as CustomFood).name === "string" &&
        typeof (item as CustomFood).calories === "number",
    );
  } catch {
    return [];
  }
}

function writeFavoritesCache(foods: CustomFood[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(FAVORITES_CACHE_KEY, JSON.stringify(foods.slice(0, 80)));
  } catch {
    // quota / private mode
  }
}

export function FavoriteFoods({
  selectedDate,
  onSaved,
  embedded = false,
  nameQuery = "",
  quickAdd = false,
}: FavoriteFoodsProps) {
  const timezone = useTimezone();
  const [foods, setFoods] = useState<CustomFood[]>([]);
  const [fromCache, setFromCache] = useState(false);
  const [logNotice, setLogNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [userAllergens, setUserAllergens] = useState<AllergenId[]>([]);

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
  }, []);
  const [name, setName] = useState("");
  const [calories, setCalories] = useState("");
  const [protein, setProtein] = useState("");
  const [fat, setFat] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fiber, setFiber] = useState("");
  const [sugar, setSugar] = useState("");
  const [portionGrams, setPortionGrams] = useState("");
  const [csvStatus, setCsvStatus] = useState<string | null>(null);
  const [recipeOpen, setRecipeOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [portionFoodId, setPortionFoodId] = useState<string | null>(null);
  const [optionMeal, setOptionMeal] = useState<MealType | "">("");
  const [portionGramsInput, setPortionGramsInput] = useState("");

  const clearForm = () => {
    setName("");
    setCalories("");
    setProtein("");
    setFat("");
    setCarbs("");
    setFiber("");
    setSugar("");
    setPortionGrams("");
    setEditingId(null);
  };

  const fillForm = (food: CustomFood) => {
    setName(food.name);
    setCalories(String(food.calories));
    setProtein(food.protein != null ? String(food.protein) : "");
    setFat(food.fat != null ? String(food.fat) : "");
    setCarbs(food.carbs != null ? String(food.carbs) : "");
    setFiber(food.fiber != null ? String(food.fiber) : "");
    setSugar(food.sugar != null ? String(food.sugar) : "");
    setPortionGrams(food.portionGrams != null ? String(food.portionGrams) : "");
    setEditingId(food.id);
    setShowForm(true);
    setRecipeOpen(false);
  };

  const load = useCallback(async () => {
    try {
      const resp = await fetch(withBasePath("/api/custom-foods"));
      if (!resp.ok) {
        const cached = readFavoritesCache();
        if (cached.length > 0) {
          setFoods(cached);
          setFromCache(true);
        }
        return;
      }
      const data = (await resp.json()) as { foods: CustomFood[] };
      writeFavoritesCache(data.foods);
      setFoods(data.foods);
      setFromCache(false);
    } catch {
      const cached = readFavoritesCache();
      if (cached.length > 0) {
        setFoods(cached);
        setFromCache(true);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function handleAdd() {
    setAdding(true);
    try {
      const parsedCalories = caloriesFromField(calories);
      if (parsedCalories == null || parsedCalories <= 0) {
        setLogNotice("Укажите калорийность больше нуля");
        return;
      }
      const portion = macroFromField(portionGrams);
      const payload = {
        name,
        calories: parsedCalories,
        protein: macroFromField(protein),
        fat: macroFromField(fat),
        carbs: macroFromField(carbs),
        fiber: macroFromField(fiber),
        sugar: macroFromField(sugar),
        portionGrams: portion != null && portion > 0 ? portion : null,
      };
      const resp = await fetch(
        withBasePath(editingId ? `/api/custom-foods/${editingId}` : "/api/custom-foods"),
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      if (resp.ok) {
        clearForm();
        setShowForm(false);
        await load();
      }
    } finally {
      setAdding(false);
    }
  }

  function openPortionPicker(food: CustomFood) {
    setPortionFoodId(food.id);
    setPortionGramsInput(
      food.portionGrams && food.portionGrams > 0 ? String(food.portionGrams) : "100",
    );
  }

  async function logFavoriteFood(
    food: CustomFood,
    gramsOverride?: number,
    mealTypeOverride?: string | null,
  ) {
    setLogNotice(null);
    const extras = buildQuickMealLogExtras(selectedDate, timezone);
    const mealType = mealTypeOverride || extras.mealType;
    const eatenAt = extras.eatenAt;

    let calories = food.calories;
    let protein = food.protein ?? undefined;
    let fat = food.fat ?? undefined;
    let carbs = food.carbs ?? undefined;
    let fiber = food.fiber ?? undefined;
    let sugar = food.sugar ?? undefined;
    let portionGrams = food.portionGrams ?? undefined;

    if (
      gramsOverride != null &&
      Number.isFinite(gramsOverride) &&
      gramsOverride > 0 &&
      food.portionGrams != null &&
      food.portionGrams > 0
    ) {
      const scaled = scaleNutritionByPortion(
        {
          calories: food.calories,
          protein: food.protein ?? undefined,
          fat: food.fat ?? undefined,
          carbs: food.carbs ?? undefined,
          fiber: food.fiber ?? undefined,
          sugar: food.sugar ?? undefined,
          portionGrams: food.portionGrams,
        },
        gramsOverride,
      );
      if (scaled) {
        calories = scaled.calories;
        protein = scaled.protein;
        fat = scaled.fat;
        carbs = scaled.carbs;
        fiber = scaled.fiber;
        sugar = scaled.sugar;
        portionGrams = scaled.portionGrams;
      }
    } else if (gramsOverride != null && Number.isFinite(gramsOverride) && gramsOverride > 0) {
      // No baseline portion stored — log requested grams with original macros as-is.
      portionGrams = Math.round(gramsOverride);
    }

    const attempt = `favorite:${selectedDate}:${food.id}`;
    const body: SaveMealInput = {
      date: selectedDate,
      dishName: food.name,
      calories,
      protein,
      fat,
      carbs,
      fiber,
      sugar,
      portionGrams,
      mealType,
      eatenAt,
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
        void fetch(withBasePath(`/api/custom-foods/${food.id}/use`), { method: "POST" });
        trackFirstMealSaveGoal();
        trackMealSavedGoal();
        setPortionFoodId(null);
        onSaved();
        return;
      }
      if (shouldQueueMealSave(resp.status, null)) {
        enqueueFailedSave(selectedDate, body);
        setLogNotice("Не удалось отправить — сохранение в очереди на устройстве");
        setPortionFoodId(null);
        onSaved();
      }
    } catch (err) {
      if (shouldQueueMealSave(null, err)) {
        enqueueFailedSave(selectedDate, body);
        setLogNotice("Не удалось отправить — сохранение в очереди на устройстве");
        setPortionFoodId(null);
        onSaved();
      }
    }
  }

  async function deleteFood(id: string) {
    await fetch(withBasePath("/api/custom-foods"), {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    await load();
  }

  async function handleCsvImport(file: File) {
    setCsvStatus(null);
    try {
      const textCsv = await file.text();
      const parsed = parseCustomFoodsCsv(textCsv);
      if (parsed.rows.length === 0) {
        setCsvStatus(parsed.errors[0] ?? "В файле нет валидных строк");
        return;
      }
      const resp = await fetch(withBasePath("/api/custom-foods"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ foods: parsed.rows }),
      });
      const data = (await resp.json()) as {
        error?: string;
        imported?: number;
        skipped?: number;
        count?: number;
        foods?: unknown[];
      };
      if (!resp.ok) throw new Error(data.error ?? "Импорт не удался");
      const imported = data.imported ?? data.count ?? data.foods?.length ?? parsed.rows.length;
      const skipped = data.skipped ?? 0;
      setCsvStatus(
        skipped > 0
          ? `Импортировано: ${imported}, пропущено: ${skipped}`
          : `Импортировано: ${imported}`,
      );
      await load();
    } catch (err) {
      setCsvStatus(friendlyError(err, "Ошибка импорта"));
    }
  }

  if (hidden && !embedded) {
    return (
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 rounded-2xl border border-dashed border-[rgba(13,115,119,0.14)] px-4 py-2.5 text-sm text-[var(--muted)] hover:border-[rgba(13,115,119,0.22)]"
        onClick={() => { showPanelToday(PANEL_ID, selectedDate); setHidden(false); }}
      >
        <span>Мои продукты</span>
        <span className="text-xs">Показать</span>
      </button>
    );
  }

  return (
    <section className={embedded ? "" : "card p-4 md:p-6"}>
      {fromCache ? (
        <p className="mb-2 text-xs text-amber-800">Офлайн: показываем сохранённые продукты с устройства</p>
      ) : null}
      {logNotice ? <p className="mb-2 text-xs text-amber-800">{logNotice}</p> : null}
      <div className="flex items-center justify-between gap-2">
        {!embedded ? <h2 className="text-base font-semibold">Мои продукты</h2> : <span className="text-sm font-semibold text-[var(--muted-strong)]">Избранное / мои продукты</span>}
        <div className="flex gap-2">
        <button
          type="button"
          className="btn btn-secondary text-sm"
          onClick={() => {
            if (showForm) {
              clearForm();
              setShowForm(false);
            } else {
              clearForm();
              setShowForm(true);
            }
          }}
        >
          {showForm ? "Отмена" : "+ Добавить"}
        </button>
        {quickAdd ? null : (
          <button
            type="button"
            className="btn btn-secondary text-sm"
            onClick={() => setRecipeOpen(!recipeOpen)}
          >
            {recipeOpen ? "Скрыть рецепт" : "Рецепт"}
          </button>
        )}
        <label className="btn btn-secondary text-sm cursor-pointer">
          CSV
          <input
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleCsvImport(file);
              e.target.value = "";
            }}
          />
        </label>
        {!embedded ? (
        <button
          type="button"
          className="btn-quiet"
          onClick={() => { hidePanelToday(PANEL_ID, selectedDate); setHidden(true); }}
        >
          Скрыть
        </button>
        ) : null}
        </div>
      </div>

      {showForm ? (
        <div className="mt-3 grid gap-2 rounded-2xl border border-[var(--border-quiet)] bg-[var(--accent-soft)]/30 p-3 sm:grid-cols-2">
          <div className="field sm:col-span-2">
            <label className="text-xs">Название</label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Омлет домашний" />
          </div>
          <div className="field">
            <label className="text-xs">Ккал</label>
            <input type="number" min="1" value={calories} onChange={(e) => setCalories(e.target.value)} />
          </div>
          <div className="field">
            <label className="text-xs">Порция, г</label>
            <input type="number" min="1" value={portionGrams} onChange={(e) => setPortionGrams(e.target.value)} />
          </div>
          <div className="field">
            <label className="text-xs">Белки, г</label>
            <input type="number" min="0" step="0.1" value={protein} onChange={(e) => setProtein(e.target.value)} />
          </div>
          <div className="field">
            <label className="text-xs">Жиры, г</label>
            <input type="number" min="0" step="0.1" value={fat} onChange={(e) => setFat(e.target.value)} />
          </div>
          <div className="field">
            <label className="text-xs">Углеводы, г</label>
            <input type="number" min="0" step="0.1" value={carbs} onChange={(e) => setCarbs(e.target.value)} />
          </div>
          <div className="field">
            <label className="text-xs">Клетчатка, г</label>
            <input type="number" min="0" step="0.1" value={fiber} onChange={(e) => setFiber(e.target.value)} />
          </div>
          <div className="field">
            <label className="text-xs">Сахар, г</label>
            <input type="number" min="0" step="0.1" value={sugar} onChange={(e) => setSugar(e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <button
              type="button"
              className="btn btn-on-tint text-sm text-[var(--accent-ink)]"
              disabled={adding || !name.trim() || !calories}
              onClick={() => void handleAdd()}
            >
              {adding
                ? "Сохраняем..."
                : editingId
                  ? "Сохранить изменения"
                  : "Сохранить продукт"}
            </button>
          </div>
        </div>
      ) : null}

      {csvStatus ? <p className="mt-2 text-xs text-[var(--muted-strong)]">{csvStatus}</p> : null}

      {recipeOpen ? (
        <div className="mt-3">
          <RecipeBuilder
            selectedDate={selectedDate}
            embedded
            onSaved={() => {
              setRecipeOpen(false);
              void load();
            }}
            onLoggedToDiary={() => {
              setRecipeOpen(false);
              onSaved();
            }}
          />
        </div>
      ) : null}

      {loading ? <div className="mt-3"><SceneSkeleton inline label="Загрузка избранного…" /></div> : null}

      {!loading && foods.length === 0 && !showForm && !recipeOpen ? (
        <div className="scene-empty mt-3">
          <p className="scene-empty__title">Избранное пока пусто</p>
          <p className="scene-empty__hint">
            Сохраните частые блюда — потом добавляйте в дневник в один тап.
          </p>
          <button
            type="button"
            className="btn btn-on-tint text-sm text-[var(--accent-ink)]"
            onClick={() => setShowForm(true)}
          >
            + Добавить продукт
          </button>
        </div>
      ) : null}

      {filterFoodsByName(foods, nameQuery).length === 0 && nameQuery.trim() ? (
        <p className="mt-3 text-sm text-[var(--muted)]">В избранном ничего не нашлось</p>
      ) : null}

      {filterFoodsByName(foods, nameQuery).length > 0 ? (
        <ul className="mt-3 divide-y divide-[rgba(13,115,119,0.08)]">
          {filterFoodsByName(foods, nameQuery).map((food) => {
            const picking = portionFoodId === food.id;
            return (
              <li key={food.id} className="py-2">
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{food.name}</p>
                    <AllergenHint text={food.name} allergens={userAllergens} />
                    <p className="text-xs text-[var(--muted)]">
                      {food.calories} ккал
                      {food.portionGrams ? ` · ${food.portionGrams} г` : ""}
                      {food.useCount > 1 ? ` · использовано ${food.useCount}×` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="min-h-11 shrink-0 rounded-lg bg-[var(--accent)] px-3 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
                    onClick={() =>
                      quickAdd ? void logFavoriteFood(food) : openPortionPicker(food)
                    }
                  >
                    {quickAdd ? "Добавить" : "+ В дневник"}
                  </button>
                  {quickAdd ? (
                    <button
                      type="button"
                      className="min-h-11 min-w-11 shrink-0 rounded-lg border border-[var(--border-quiet)] text-lg"
                      aria-label={`Приём и порция: ${food.name}`}
                      onClick={() => {
                        setOptionMeal("");
                        openPortionPicker(food);
                      }}
                    >
                      …
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="shrink-0 rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--accent-soft)] hover:text-[var(--muted-strong)]"
                    aria-label="Редактировать"
                    onClick={() => fillForm(food)}
                  >
                    <EditIcon />
                  </button>
                  <button
                    type="button"
                    className="shrink-0 rounded-lg p-1.5 text-[var(--muted)] hover:bg-red-50 hover:text-red-600"
                    aria-label="Удалить"
                    onClick={() => void deleteFood(food.id)}
                  >
                    <TrashIcon />
                  </button>
                </div>
                {picking ? (
                  <div className="mt-2 flex flex-wrap items-end gap-2 rounded-xl bg-[var(--surface-mist)] px-3 py-2">
                    {quickAdd ? (
                      <div className="flex w-full flex-wrap gap-1" role="group" aria-label="Приём пищи">
                        {(Object.keys(MEAL_TYPE_LABELS) as MealType[]).map((type) => (
                          <button
                            key={type}
                            type="button"
                            className={`min-h-11 rounded-full px-3 text-xs font-semibold ${
                              optionMeal === type
                                ? "bg-[var(--accent-fill)] text-[var(--on-accent)]"
                                : "bg-[var(--card)]"
                            }`}
                            onClick={() => setOptionMeal(type)}
                          >
                            {MEAL_TYPE_LABELS[type]}
                          </button>
                        ))}
                      </div>
                    ) : null}
                    <label className="flex flex-col gap-1 text-xs text-[var(--muted)]">
                      Порция, г
                      <input
                        type="number"
                        min="1"
                        inputMode="decimal"
                        className="w-28 rounded-lg border border-[rgba(13,115,119,0.14)] px-2 py-2 text-base text-[var(--foreground)]"
                        value={portionGramsInput}
                        onChange={(e) => setPortionGramsInput(e.target.value)}
                      />
                    </label>
                    <button
                      type="button"
                      className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
                      onClick={() => {
                        const grams = Number(portionGramsInput.replace(",", "."));
                        if (!Number.isFinite(grams) || grams <= 0) {
                          setLogNotice("Укажите порцию больше 0 г");
                          return;
                        }
                        void logFavoriteFood(food, grams, optionMeal || null);
                      }}
                    >
                      Добавить
                    </button>
                    {food.portionGrams && food.portionGrams > 0 ? (
                      <button
                        type="button"
                        className="rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--accent-ink)]"
                        onClick={() => void logFavoriteFood(food, food.portionGrams!, optionMeal || null)}
                      >
                        Вся порция ({food.portionGrams} г)
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="rounded-lg px-2 py-1.5 text-xs text-[var(--muted)]"
                      onClick={() => setPortionFoodId(null)}
                    >
                      Отмена
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
