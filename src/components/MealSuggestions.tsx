"use client";
import { friendlyError } from "@/lib/read-api-json";

import { useEffect, useState } from "react";
import { AllergenHint } from "@/components/AllergenHint";
import { SceneBusy } from "@/components/SceneSkeleton";
import { parseAllergensJson, type AllergenId } from "@/lib/allergens";
import { trackFirstMealSaveGoal, trackMealSavedGoal } from "@/lib/metrika-funnel";
import { clientRequestIdForAttempt, finishClientRequestAttempt } from "@/lib/meal-request-id";
import { buildQuickMealLogExtras } from "@/lib/quick-meal-log";
import { withBasePath } from "@/lib/paths";
import { hidePanelToday, isPanelHiddenToday, showPanelToday } from "@/lib/panel-visibility";
import { hasFreshPostWorkoutNudge } from "@/lib/post-workout-nudge";
import { useTimezone } from "@/lib/use-timezone";

const PANEL_ID = "suggestions";

type Suggestion = {
  name: string;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  portionGrams: number;
  why: string;
  category: "protein" | "carbs" | "fat" | "balanced" | "light";
};

type ApiResponse = {
  suggestions: Suggestion[];
  eaten?: { calories: number; protein: number; fat: number; carbs: number };
  target?: { calories: number; protein: number; fat: number; carbs: number };
  remaining?: { calories: number; protein: number; fat: number; carbs: number };
  pctCalories?: number;
  tip?: string;
  reason?: string;
  error?: string;
};

const CATEGORY_LABELS: Record<string, { label: string; color: string }> = {
  protein: { label: "Белковое", color: "bg-[var(--accent-soft)] text-[var(--accent-ink)]" },
  carbs: { label: "Углеводы", color: "bg-[var(--accent-carbs-soft)] text-[var(--accent-ink)]" },
  fat: { label: "Жиры", color: "bg-amber-100 text-amber-800" },
  balanced: { label: "Баланс", color: "bg-[var(--accent-soft)] text-[var(--muted-strong)]" },
  light: { label: "Лёгкое", color: "bg-[var(--accent-water-soft)] text-[var(--accent-ink)]" },
};

function MacroBar({
  label,
  eaten,
  target,
  color,
}: {
  label: string;
  eaten: number;
  target: number;
  color: string;
}) {
  const pct = target > 0 ? Math.min(100, Math.round((eaten / target) * 100)) : 0;
  const over = eaten > target;
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex justify-between text-xs font-medium text-[var(--muted-strong)]">
        <span>{label}</span>
        <span className={over ? "text-rose-600" : ""}>{eaten}/{target} г</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-[var(--accent-soft)]">
        <div
          className={`h-1.5 rounded-full transition-all ${over ? "bg-rose-400" : color}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function MealSuggestions({
  selectedDate,
  totalCalories,
  embedded = false,
  onSaved,
}: {
  selectedDate: string;
  totalCalories: number;
  embedded?: boolean;
  onSaved?: () => void;
}) {
  const timezone = useTimezone();
  const [data, setData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [addingIndex, setAddingIndex] = useState<number | null>(null);
  const [addError, setAddError] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [userAllergens, setUserAllergens] = useState<AllergenId[]>([]);

  useEffect(() => {
    setHidden(isPanelHiddenToday(PANEL_ID, selectedDate));
    setData(null);
    setVisible(false);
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

  async function load() {
    setLoading(true);
    setAddError(null);
    try {
      const params = new URLSearchParams({ date: selectedDate });
      if (hasFreshPostWorkoutNudge()) params.set("postWorkout", "1");
      const resp = await fetch(withBasePath(`/api/suggestions?${params}`));
      const json = (await resp.json()) as ApiResponse;
      setData(json);
    } finally {
      setLoading(false);
    }
  }

  async function addSuggestion(suggestion: Suggestion, index: number) {
    setAddingIndex(index);
    setAddError(null);
    const attempt = `suggest:${selectedDate}:${suggestion.name}:${suggestion.calories}`;
    try {
      const { mealType, eatenAt } = buildQuickMealLogExtras(selectedDate, timezone);
      const resp = await fetch(withBasePath("/api/meals"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedDate,
          dishName: suggestion.name,
          calories: suggestion.calories,
          protein: suggestion.protein || undefined,
          fat: suggestion.fat || undefined,
          carbs: suggestion.carbs || undefined,
          portionGrams: suggestion.portionGrams || undefined,
          mealType,
          eatenAt,
          clientRequestId: clientRequestIdForAttempt(attempt),
        }),
      });
      const payload = (await resp.json()) as { error?: string };
      if (!resp.ok) {
        throw new Error(payload.error ?? "Не удалось добавить");
      }
      finishClientRequestAttempt(attempt);
      trackFirstMealSaveGoal();
      trackMealSavedGoal();
      onSaved?.();
    } catch (err) {
      setAddError(friendlyError(err, "Не удалось добавить"));
    } finally {
      setAddingIndex(null);
    }
  }

  if (hidden && !embedded) {
    return (
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 rounded-2xl border border-dashed border-[rgba(13,115,119,0.14)] px-4 py-2.5 text-sm text-[var(--muted)] hover:border-[rgba(13,115,119,0.22)]"
        onClick={() => { showPanelToday(PANEL_ID, selectedDate); setHidden(false); }}
      >
        <span>Рекомендации AI</span>
        <span className="text-xs">Показать</span>
      </button>
    );
  }

  if (!visible) {
    return (
      <button
        type="button"
        className={`flex w-full items-center gap-3 rounded-2xl border border-dashed border-[var(--border-quiet)] px-4 py-3.5 text-sm text-[var(--accent)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] ${embedded ? "border-[rgba(13,115,119,0.14)]" : ""}`}
        onClick={() => { setVisible(true); void load(); }}
      >
        <div className="text-left">
          <p className="font-semibold">
            {totalCalories === 0 ? "Что съесть, чтобы попасть в норму?" : "Что ещё съесть до цели?"}
          </p>
          <p className="text-xs text-[var(--accent)]">
            Остаток калорий и белка → 3 конкретных блюда
          </p>
        </div>
      </button>
    );
  }

  return (
    <section className={embedded ? "overflow-hidden" : "card overflow-hidden"}>
      {/* Header */}
      <div className={`flex items-center justify-between gap-2 ${embedded ? "pb-3" : "px-4 py-3 md:px-6"}`}>
        {!embedded ? <h2 className="text-base font-semibold">Рекомендации AI</h2> : <span className="text-sm font-semibold text-[var(--muted-strong)]">Подбор AI</span>}
        <div className="flex gap-2">
          <button
            type="button"
            className="btn-quiet"
            onClick={() => { setData(null); void load(); }}
            disabled={loading}
          >
            Обновить
          </button>
          {!embedded ? (
          <button
            type="button"
            className="btn-quiet"
            onClick={() => { hidePanelToday(PANEL_ID, selectedDate); setHidden(true); setVisible(false); }}
          >
            Скрыть
          </button>
          ) : null}
        </div>
      </div>

      {/* Progress summary */}
      {data?.eaten && data.target ? (
        <div className="border-t border-[rgba(13,115,119,0.08)] bg-[var(--surface-mist)]/60 px-4 py-3 md:px-6">
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <span className="text-sm font-medium text-[var(--muted-strong)]">
              {data.eaten.calories} / {data.target.calories} ккал
            </span>
            <span className={`text-xs font-semibold ${(data.pctCalories ?? 0) > 100 ? "text-rose-600" : "text-[var(--accent)]"}`}>
              {data.pctCalories}%
            </span>
          </div>
          {/* Calorie bar */}
          <div className="mb-3 h-2 overflow-hidden rounded-full bg-[var(--accent-soft)]">
            <div
              className={`h-2 rounded-full transition-all ${(data.pctCalories ?? 0) > 100 ? "bg-rose-400" : "bg-[var(--accent)]"}`}
              style={{ width: `${Math.min(100, data.pctCalories ?? 0)}%` }}
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <MacroBar label="Белки" eaten={data.eaten.protein} target={data.target.protein} color="bg-[var(--accent)]" />
            <MacroBar label="Жиры" eaten={data.eaten.fat} target={data.target.fat} color="bg-amber-400" />
            <MacroBar label="Углеводы" eaten={data.eaten.carbs} target={data.target.carbs} color="bg-[var(--accent-carbs)]" />
          </div>
          {data.tip ? (
            <p className="mt-2 text-xs text-[var(--muted)]">{data.tip}</p>
          ) : null}
        </div>
      ) : null}

      {/* Loading */}
      {loading ? (
        <div className="flex items-center gap-2 px-4 py-4 text-sm text-[var(--muted)] md:px-6">
          <SceneBusy />
          Анализируем рацион и подбираем блюда...
        </div>
      ) : null}

      {/* Reason / empty state */}
      {data?.reason && !loading ? (
        <div className="px-4 py-4 md:px-6">
          <p className="text-sm text-[var(--muted-strong)]">{data.reason}</p>
        </div>
      ) : null}

      {/* Remaining macros */}
      {data?.remaining && !data.reason && !loading ? (
        <div className="border-t border-[rgba(13,115,119,0.08)] px-4 pt-3 text-xs text-[var(--muted)] md:px-6">
          <span className="font-medium text-[var(--muted-strong)]">Осталось до цели: </span>
          <span className="font-semibold text-[var(--accent-ink)]">
            {data.remaining.calories} ккал
          </span>
          {" · белок "}
          <span className="font-semibold text-[var(--accent-ink)]">{data.remaining.protein} г</span>
          {" · Ж "}
          {data.remaining.fat} г · У {data.remaining.carbs} г
        </div>
      ) : null}

      {/* Suggestions */}
      {addError ? (
        <p className="px-4 pt-2 text-sm text-red-600 md:px-6" role="alert">
          {addError}
        </p>
      ) : null}

      {data?.suggestions && data.suggestions.length > 0 && !loading ? (
        <ul className="divide-y divide-[rgba(13,115,119,0.08)] px-4 py-2 md:px-6">
          {data.suggestions.map((s, i) => {
            const cat = CATEGORY_LABELS[s.category] ?? CATEGORY_LABELS.balanced;
            const busy = addingIndex === i;
            return (
              <li key={i} className="py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-semibold text-[var(--foreground)]">{s.name}</p>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${cat.color}`}>
                        {cat.label}
                      </span>
                    </div>
                    <AllergenHint text={s.name} allergens={userAllergens} />
                    {s.why ? <p className="mt-1 text-xs text-[var(--muted)]">{s.why}</p> : null}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <div className="text-right">
                      <p className="text-sm font-bold text-[var(--accent)]">{s.calories} ккал</p>
                      {s.portionGrams ? <p className="text-xs text-[var(--muted)]">{s.portionGrams} г</p> : null}
                    </div>
                    <button
                      type="button"
                      className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
                      disabled={busy || addingIndex != null}
                      onClick={() => void addSuggestion(s, i)}
                    >
                      {busy ? "Добавляем…" : "+ В дневник"}
                    </button>
                  </div>
                </div>
                {(s.protein || s.fat || s.carbs) ? (
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    Б {s.protein} · Ж {s.fat} · У {s.carbs} г
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}

      {/* Retry */}
      {data && !loading && data.suggestions.length === 0 && !data.reason ? (
        <div className="px-4 pb-4 md:px-6">
          <button type="button" className="btn btn-secondary text-sm" onClick={() => void load()}>
            Попробовать ещё раз
          </button>
        </div>
      ) : null}
    </section>
  );
}
