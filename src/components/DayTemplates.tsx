"use client";

import { useCallback, useEffect, useState } from "react";
import {
  createDayTemplate,
  deleteDayTemplate,
  loadDayTemplates,
  saveDayTemplates,
  type DayTemplate,
  type DayTemplateMeal,
} from "@/lib/day-templates";
import { withBasePath } from "@/lib/paths";
import { clientRequestIdForAttempt, finishClientRequestAttempt } from "@/lib/meal-request-id";
import { mealsForTemplateInsert, readTemplateScope } from "@/lib/meal-template";
import { filterFoodsByName } from "@/lib/my-food";
import { buildQuickMealLogExtras } from "@/lib/quick-meal-log";
import { useTimezone } from "@/lib/use-timezone";
import type { MealEntry } from "@/types";
import { MEAL_TYPE_LABELS, type MealType } from "@/types";

type DayTemplatesProps = {
  selectedDate: string;
  refreshKey: number;
  onSaved: () => void;
  nameQuery?: string;
};

type ApiTemplate = DayTemplate & { synced?: boolean };

export function DayTemplates({ selectedDate, refreshKey, onSaved, nameQuery = "" }: DayTemplatesProps) {
  const timezone = useTimezone();
  const [templates, setTemplates] = useState<DayTemplate[]>([]);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [applying, setApplying] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dayMeals, setDayMeals] = useState<DayTemplateMeal[]>([]);
  const [synced, setSynced] = useState(false);
  const [offlineNote, setOfflineNote] = useState(false);

  const refreshLocal = useCallback(() => {
    setTemplates(loadDayTemplates());
  }, []);

  const syncFromServer = useCallback(async () => {
    try {
      const resp = await fetch(withBasePath("/api/day-templates"), { cache: "no-store" });
      if (!resp.ok) {
        refreshLocal();
        setSynced(false);
        setOfflineNote(true);
        return;
      }
      const data = (await resp.json()) as { templates?: ApiTemplate[] };
      const remote = data.templates ?? [];
      if (remote.length > 0) {
        saveDayTemplates(remote);
        setTemplates(remote);
        setSynced(true);
        setOfflineNote(false);
        return;
      }
      const local = loadDayTemplates();
      if (local.length === 0) {
        setTemplates([]);
        setSynced(true);
        setOfflineNote(false);
        return;
      }
      const migrated: DayTemplate[] = [];
      for (const tpl of local) {
        try {
          const createResp = await fetch(withBasePath("/api/day-templates"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: tpl.name, meals: tpl.meals }),
          });
          if (createResp.ok) {
            const created = (await createResp.json()) as { template: DayTemplate };
            migrated.push(created.template);
          } else {
            migrated.push(tpl);
          }
        } catch {
          migrated.push(tpl);
        }
      }
      saveDayTemplates(migrated);
      setTemplates(migrated);
      setSynced(true);
      setOfflineNote(false);
    } catch {
      refreshLocal();
      setSynced(false);
      setOfflineNote(true);
    }
  }, [refreshLocal]);

  useEffect(() => {
    void syncFromServer();
  }, [syncFromServer, refreshKey]);

  useEffect(() => {
    void (async () => {
      try {
        const resp = await fetch(withBasePath(`/api/meals?date=${selectedDate}`), {
          cache: "no-store",
        });
        if (!resp.ok) return;
        const data = (await resp.json()) as { entries?: MealEntry[] };
        setDayMeals(
          (data.entries ?? []).map((e) => ({
            dishName: e.dishName,
            calories: e.calories,
            protein: e.protein,
            fat: e.fat,
            carbs: e.carbs,
            fiber: e.fiber,
            sugar: e.sugar,
            portionGrams: e.portionGrams,
            mealType: e.mealType,
          })),
        );
      } catch {
        // non-critical
      }
    })();
  }, [selectedDate, refreshKey]);

  async function handleSave() {
    if (dayMeals.length === 0) {
      setError("В дневнике за этот день нет блюд");
      return;
    }
    setSaving(true);
    setError(null);
    const label = name.trim() || `День ${selectedDate}`;
    try {
      const resp = await fetch(withBasePath("/api/day-templates"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: label, meals: dayMeals }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { template: DayTemplate };
        const next = [data.template, ...loadDayTemplates().filter((t) => t.id !== data.template.id)];
        saveDayTemplates(next);
        setTemplates(next);
        setName("");
        setSynced(true);
        setOfflineNote(false);
        return;
      }
      createDayTemplate(label, dayMeals);
      setName("");
      refreshLocal();
      setSynced(false);
      setOfflineNote(true);
    } catch {
      createDayTemplate(label, dayMeals);
      setName("");
      refreshLocal();
      setSynced(false);
      setOfflineNote(true);
    } finally {
      setSaving(false);
    }
  }

  async function handleApply(template: DayTemplate) {
    setApplying(template.id);
    setError(null);
    try {
      const target = buildQuickMealLogExtras(selectedDate, timezone).mealType;
      const meals = mealsForTemplateInsert(template, target);
      for (let index = 0; index < meals.length; index += 1) {
        const meal = meals[index]!;
        const attempt = `template:${selectedDate}:${template.id}:${index}`;
        const resp = await fetch(withBasePath("/api/meals"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            date: selectedDate,
            dishName: meal.dishName,
            calories: meal.calories,
            protein: meal.protein,
            fat: meal.fat,
            carbs: meal.carbs,
            fiber: meal.fiber,
            sugar: meal.sugar,
            portionGrams: meal.portionGrams,
            mealType: meal.mealType,
            clientRequestId: clientRequestIdForAttempt(attempt),
          }),
        });
        if (!resp.ok) {
          setError("Не удалось применить шаблон");
          return;
        }
      }
      for (let index = 0; index < meals.length; index += 1) {
        finishClientRequestAttempt(`template:${selectedDate}:${template.id}:${index}`);
      }
      onSaved();
    } finally {
      setApplying(null);
    }
  }

  async function handleDelete(id: string) {
    try {
      await fetch(withBasePath("/api/day-templates"), {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
    } catch {
      // local delete still runs
    }
    deleteDayTemplate(id);
    refreshLocal();
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-[var(--muted)]">
        Сохраните текущий день как шаблон и применяйте его позже.
        {synced
          ? " Синхронизируется с аккаунтом."
          : offlineNote
            ? " Сейчас только на этом устройстве (офлайн)."
            : " Хранится на устройстве и на сервере."}
      </p>

      <div className="flex flex-wrap items-end gap-2">
        <div className="field min-w-[10rem] flex-1">
          <label className="text-xs">Название шаблона</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={`День ${selectedDate}`}
          />
        </div>
        <button
          type="button"
          className="btn btn-on-tint text-sm text-[var(--accent-ink)]"
          disabled={saving || dayMeals.length === 0}
          onClick={() => void handleSave()}
        >
          {saving ? "Сохраняем…" : `Сохранить день (${dayMeals.length})`}
        </button>
      </div>

      {error ? <p className="text-xs text-red-600">{error}</p> : null}

      {templates.length > 0 &&
      filterFoodsByName(templates.map((tpl) => ({ ...tpl, name: tpl.name })), nameQuery).length === 0 ? (
        <p className="text-sm text-[var(--muted)]">В шаблонах ничего не нашлось</p>
      ) : null}

      {templates.length === 0 ? (
        <div className="scene-empty">
          <p className="scene-empty__title">Пока нет шаблонов</p>
          <p className="scene-empty__hint">Сохраните заполненный день — потом примените одним тапом.</p>
        </div>
      ) : (
        <ul className="divide-y divide-[rgba(13,115,119,0.08)]">
          {filterFoodsByName(
            templates.map((tpl) => ({ ...tpl, name: tpl.name })),
            nameQuery,
          ).map((tpl) => {
            const scope = readTemplateScope(tpl);
            const slot =
              tpl.mealType && tpl.mealType in MEAL_TYPE_LABELS
                ? MEAL_TYPE_LABELS[tpl.mealType as MealType]
                : null;
            return (
            <li key={tpl.id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-[var(--foreground)]">{tpl.name}</p>
                <p className="text-xs text-[var(--muted)]">
                  {scope === "meal" ? `Набор${slot ? ` · ${slot}` : ""}` : "Весь день"}
                  {" · "}
                  {tpl.meals.length}{" "}
                  {tpl.meals.length === 1 ? "блюдо" : tpl.meals.length < 5 ? "блюда" : "блюд"}
                  {" · "}
                  {tpl.meals.reduce((s, m) => s + m.calories, 0)} ккал
                </p>
              </div>
              <button
                type="button"
                className="min-h-11 shrink-0 rounded-lg bg-[var(--accent)] px-3 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
                disabled={applying !== null}
                onClick={() => void handleApply(tpl)}
              >
                {applying === tpl.id ? "…" : scope === "meal" ? "Вставить" : "Применить"}
              </button>
              <button
                type="button"
                className="shrink-0 rounded-lg px-2 py-1.5 text-xs font-semibold text-[var(--muted)] hover:bg-red-50 hover:text-red-600"
                disabled={applying !== null}
                onClick={() => void handleDelete(tpl.id)}
              >
                Удалить
              </button>
            </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
