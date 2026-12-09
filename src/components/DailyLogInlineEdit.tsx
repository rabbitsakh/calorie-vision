"use client";
import { friendlyError } from "@/lib/read-api-json";

import { useEffect, useRef, useState } from "react";
import type { MealEntry } from "@/types";
import { MEAL_TYPE_LABELS, MEAL_TYPE_SHORT_LABELS } from "@/types";
import {
  dateKeyAndTimeToIso,
  formatTimeShort,
  toTimeInputValue,
} from "@/lib/dates";
import { withBasePath } from "@/lib/paths";
import { decodeHtmlEntities } from "@/lib/html-text";
import { caloriesFromField, macroFromField } from "@/lib/known-calories";
import { macrosDivergeFromCalories, scaleMacrosToCalories } from "@/lib/macro-scale";
import {
  formatMacro,
  nutritionBaseline,
  scaleNutritionByPortion,
  type NutritionValues,
} from "@/lib/nutrition";
import { splitQuickPortion } from "@/lib/quick-log";
import {
  PORTION_FACTORS,
  PORTION_MAX_G,
  PORTION_MIN_G,
  PORTION_STEP_G,
  gramsFromDelta,
  gramsFromFactor,
  scaleMacrosByFactor,
  type PortionMacros,
} from "@/lib/portion-adjust";

export type EditPatch = {
  dishName: string;
  calories: number;
  protein?: number | null;
  fat?: number | null;
  carbs?: number | null;
  fiber?: number | null;
  sugar?: number | null;
  portionGrams?: number | null;
  brand?: string | null;
  lookupMode?: string | null;
  mealType?: string | null;
  eatenAt?: string | null;
  /** Move entry to another diary day (YYYY-MM-DD). */
  date?: string;
};

export function mealTypeBadgeClass(mealType: string | null | undefined): string {
  if (mealType === "BREAKFAST") return "meal-type-badge-breakfast";
  if (mealType === "LUNCH") return "meal-type-badge-lunch";
  if (mealType === "DINNER") return "meal-type-badge-dinner";
  if (mealType === "SNACK") return "meal-type-badge-snack";
  return "meal-type-badge-default";
}

export function InlineEdit({
  entry,
  timezone,
  onSave,
  onCancel,
}: {
  entry: MealEntry;
  timezone?: string | null;
  onSave: (patch: EditPatch) => Promise<void>;
  onCancel: () => void;
}) {
  const namedPortion = splitQuickPortion(decodeHtmlEntities(entry.dishName));
  const seededGrams =
    entry.portionGrams != null && Number.isFinite(entry.portionGrams) && entry.portionGrams > 0
      ? entry.portionGrams
      : namedPortion.grams != null && namedPortion.grams > 0
        ? namedPortion.grams
        : null;
  const canScalePortion = seededGrams != null && seededGrams > 0;
  const portionBaselineRef = useRef<NutritionValues | null>(
    nutritionBaseline({
      calories: entry.calories,
      protein: entry.protein,
      fat: entry.fat,
      carbs: entry.carbs,
      fiber: entry.fiber,
      sugar: entry.sugar,
      portionGrams: seededGrams,
    }),
  );
  const [dishName, setDishName] = useState(decodeHtmlEntities(entry.dishName));
  const [calories, setCalories] = useState(String(entry.calories));
  const [macrosEdited, setMacrosEdited] = useState(false);
  const [protein, setProtein] = useState(entry.protein != null ? String(entry.protein) : "");
  const [fat, setFat] = useState(entry.fat != null ? String(entry.fat) : "");
  const [carbs, setCarbs] = useState(entry.carbs != null ? String(entry.carbs) : "");
  const [fiber, setFiber] = useState(entry.fiber != null ? String(entry.fiber) : "");
  const [sugar, setSugar] = useState(entry.sugar != null ? String(entry.sugar) : "");
  const [portionGrams, setPortionGrams] = useState(seededGrams != null ? String(seededGrams) : "");
  const macroBaselineRef = useRef<PortionMacros>({
    calories: entry.calories,
    protein: entry.protein ?? undefined,
    fat: entry.fat ?? undefined,
    carbs: entry.carbs ?? undefined,
    fiber: entry.fiber ?? undefined,
    sugar: entry.sugar ?? undefined,
  });
  const [mealType, setMealType] = useState(entry.mealType ?? "");
  const [mealDate, setMealDate] = useState(entry.date);
  const [eatenTime, setEatenTime] = useState(() =>
    toTimeInputValue(entry.eatenAt ?? entry.createdAt, timezone),
  );
  const [historyPortions, setHistoryPortions] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleCaloriesChange(value: string) {
    if (macrosEdited) {
      setCalories(value);
      return;
    }
    const previous = Number(calories);
    const next = Number(value);
    setCalories(value);
    if (!(previous > 0) || !(next > 0) || previous === next) return;
    const scaled = scaleMacrosToCalories(previous, next, {
      protein: macroFromField(protein),
      fat: macroFromField(fat),
      carbs: macroFromField(carbs),
      fiber: macroFromField(fiber),
      sugar: macroFromField(sugar),
    });
    if (scaled.protein != null) setProtein(formatMacro(scaled.protein));
    if (scaled.fat != null) setFat(formatMacro(scaled.fat));
    if (scaled.carbs != null) setCarbs(formatMacro(scaled.carbs));
    if (scaled.fiber != null) setFiber(formatMacro(scaled.fiber));
    if (scaled.sugar != null) setSugar(formatMacro(scaled.sugar));
  }

  function handlePortionChange(value: string) {
    setPortionGrams(value);
    const grams = Number(value);
    const baseline = portionBaselineRef.current;
    if (!baseline || !Number.isFinite(grams) || grams <= 0) {
      return;
    }
    const scaled = scaleNutritionByPortion(baseline, grams);
    if (!scaled) return;
    setCalories(String(scaled.calories));
    setProtein(scaled.protein != null ? formatMacro(scaled.protein) : "");
    setFat(scaled.fat != null ? formatMacro(scaled.fat) : "");
    setCarbs(scaled.carbs != null ? formatMacro(scaled.carbs) : "");
    setFiber(scaled.fiber != null ? formatMacro(scaled.fiber) : "");
    setSugar(scaled.sugar != null ? formatMacro(scaled.sugar) : "");
  }

  function applyMacroFactor(factor: number) {
    const scaled = scaleMacrosByFactor(macroBaselineRef.current, factor);
    setCalories(String(scaled.calories));
    setProtein(scaled.protein != null ? formatMacro(scaled.protein) : "");
    setFat(scaled.fat != null ? formatMacro(scaled.fat) : "");
    setCarbs(scaled.carbs != null ? formatMacro(scaled.carbs) : "");
    setFiber(scaled.fiber != null ? formatMacro(scaled.fiber) : "");
    setSugar(scaled.sugar != null ? formatMacro(scaled.sugar) : "");
  }

  function applyPortionFactor(factor: number) {
    const baseline = portionBaselineRef.current;
    if (!baseline) {
      applyMacroFactor(factor);
      return;
    }
    handlePortionChange(String(gramsFromFactor(baseline.portionGrams, factor)));
  }

  function applyPortionDelta(delta: number) {
    const current = Number(portionGrams);
    const base =
      Number.isFinite(current) && current > 0
        ? current
        : portionBaselineRef.current?.portionGrams ?? PORTION_MIN_G;
    handlePortionChange(String(gramsFromDelta(base, delta)));
  }

  useEffect(() => {
    const name = dishName.trim();
    if (name.length < 2) {
      setHistoryPortions([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const resp = await fetch(
            withBasePath(`/api/meals/portion-history?dishName=${encodeURIComponent(name)}`),
            { signal: controller.signal, cache: "no-store" },
          );
          if (!resp.ok) return;
          const data = (await resp.json()) as { portions?: number[] };
          setHistoryPortions(Array.isArray(data.portions) ? data.portions : []);
        } catch {
          // ignore
        }
      })();
    }, 250);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [dishName]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const dateKey = mealDate.trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
        throw new Error("Укажите корректную дату");
      }
      const eatenAt = dateKeyAndTimeToIso(dateKey, eatenTime, timezone);
      if (!eatenAt) {
        throw new Error("Укажите корректное время");
      }
      const parsedCalories = caloriesFromField(calories);
      if (parsedCalories == null) {
        throw new Error("Укажите корректную калорийность");
      }
      const portion = macroFromField(portionGrams);
      await onSave({
        dishName,
        calories: parsedCalories,
        protein: macroFromField(protein),
        fat: macroFromField(fat),
        carbs: macroFromField(carbs),
        fiber: macroFromField(fiber),
        sugar: macroFromField(sugar),
        portionGrams: portion != null && portion > 0 ? portion : null,
        mealType: mealType || null,
        eatenAt,
        ...(dateKey !== entry.date ? { date: dateKey } : {}),
      });
    } catch (err) {
      setError(friendlyError(err, "Ошибка сохранения"));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-3 rounded-2xl border border-[var(--border-quiet)] bg-[var(--accent-soft)]/30 p-4">
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="field sm:col-span-2">
          <label className="text-xs">Название</label>
          <input className="text-base" value={dishName} onChange={(e) => setDishName(e.target.value)} required />
        </div>
        <div className="field">
          <label className="text-xs">Калории, ккал</label>
          <input type="number" min="0" inputMode="decimal" className="text-base" value={calories} onChange={(e) => handleCaloriesChange(e.target.value)} required />
          {macrosEdited &&
          macrosDivergeFromCalories({
            name: dishName,
            kcal: Number(calories),
            protein: macroFromField(protein),
            fat: macroFromField(fat),
            carbs: macroFromField(carbs),
            portionGrams: Number(portionGrams),
          }) ? (
            <p className="mt-1 text-xs font-semibold text-amber-800">
              Ккал не сходятся с БЖУ. Проверьте цифры.
            </p>
          ) : null}
        </div>
        <div className="field">
          <label className="text-xs">Порция, г</label>
          <input type="number" min="1" inputMode="decimal" className="text-base tabular-nums" value={portionGrams} onChange={(e) => handlePortionChange(e.target.value)} />
          <div className="mt-2 flex flex-wrap gap-2">
            {PORTION_FACTORS.map((item) => (
              <button
                key={item.id}
                type="button"
                className="min-h-11 min-w-11 rounded-[var(--radius-control)] bg-[var(--accent-soft)] px-3 text-sm font-semibold text-[var(--accent-ink)]"
                onClick={() => applyPortionFactor(item.factor)}
              >
                {item.label}
              </button>
            ))}
            {canScalePortion ? (
              <>
                <button
                  type="button"
                  className="min-h-11 rounded-[var(--radius-control)] bg-[var(--surface-mist)] px-3 text-sm font-semibold text-[var(--foreground)]"
                  onClick={() => applyPortionDelta(-50)}
                >
                  −50 г
                </button>
                <button
                  type="button"
                  className="min-h-11 rounded-[var(--radius-control)] bg-[var(--surface-mist)] px-3 text-sm font-semibold text-[var(--foreground)]"
                  onClick={() => applyPortionDelta(50)}
                >
                  +50 г
                </button>
              </>
            ) : null}
          </div>
          {canScalePortion ? (
            <label className="mt-2 flex flex-col gap-1 text-xs text-[var(--muted)]">
              Ползунок, г
              <input
                type="range"
                min={PORTION_MIN_G}
                max={PORTION_MAX_G}
                step={PORTION_STEP_G}
                value={(() => {
                  const current = Number(portionGrams);
                  if (Number.isFinite(current) && current > 0) {
                    return Math.min(PORTION_MAX_G, Math.max(PORTION_MIN_G, current));
                  }
                  return portionBaselineRef.current?.portionGrams ?? PORTION_MIN_G;
                })()}
                onChange={(event) => handlePortionChange(event.target.value)}
                aria-label="Порция, граммы"
              />
            </label>
          ) : null}
          {historyPortions.length > 0 ? (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {historyPortions.map((grams) => (
                <button
                  key={grams}
                  type="button"
                  className={`rounded-full px-2.5 py-0.5 text-[length:var(--type-caption-size)] font-semibold transition-colors ${
                    Number(portionGrams) === grams
                      ? "bg-[var(--accent)] text-white"
                      : "bg-white text-[var(--muted-strong)] ring-1 ring-[var(--border-quiet)] hover:bg-[var(--surface-mist)]"
                  }`}
                  onClick={() => handlePortionChange(String(grams))}
                >
                  {grams} г
                </button>
              ))}
            </div>
          ) : null}
          {canScalePortion ? (
            <p className="mt-1 text-[length:var(--type-caption-size)] text-[var(--muted)]">Ккал и БЖУ пересчитаются от исходной порции</p>
          ) : null}
        </div>
        <div className="field">
          <label className="text-xs">Дата</label>
          <input
            type="date"
            className="text-base"
            value={mealDate}
            onChange={(e) => setMealDate(e.target.value)}
            required
          />
        </div>
        <div className="field">
          <label className="text-xs">Время</label>
          <input
            type="time"
            className="text-base"
            value={eatenTime}
            onChange={(e) => setEatenTime(e.target.value)}
            required
          />
        </div>
        <div className="field">
          <label className="text-xs">Белки, г</label>
          <input type="number" min="0" step="0.1" inputMode="decimal" className="text-base" value={protein} onChange={(e) => { setMacrosEdited(true); setProtein(e.target.value); }} />
        </div>
        <div className="field">
          <label className="text-xs">Жиры, г</label>
          <input type="number" min="0" step="0.1" inputMode="decimal" className="text-base" value={fat} onChange={(e) => { setMacrosEdited(true); setFat(e.target.value); }} />
        </div>
        <div className="field">
          <label className="text-xs">Углеводы, г</label>
          <input type="number" min="0" step="0.1" inputMode="decimal" className="text-base" value={carbs} onChange={(e) => { setMacrosEdited(true); setCarbs(e.target.value); }} />
        </div>
        <div className="field">
          <label className="text-xs">Клетчатка, г</label>
          <input type="number" min="0" step="0.1" inputMode="decimal" className="text-base" value={fiber} onChange={(e) => setFiber(e.target.value)} />
        </div>
        <div className="field">
          <label className="text-xs">Сахар, г</label>
          <input type="number" min="0" step="0.1" inputMode="decimal" className="text-base" value={sugar} onChange={(e) => setSugar(e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <p className="mb-1.5 text-xs font-semibold text-[var(--muted)]">Приём пищи</p>
          <div className="flex flex-wrap gap-1">
            {(Object.entries(MEAL_TYPE_LABELS) as Array<[string, string]>).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  mealType === value
                    ? "bg-[var(--accent)] text-white"
                    : "bg-white text-[var(--muted-strong)] ring-1 ring-[var(--border-quiet)] hover:bg-[var(--surface-mist)]"
                }`}
                onClick={() => setMealType(mealType === value ? "" : value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
      <div className="flex gap-2">
        <button type="submit" className="btn btn-on-tint text-sm text-[var(--accent-ink)]" disabled={saving}>{saving ? "Сохраняем..." : "Сохранить"}</button>
        <button type="button" className="btn btn-secondary text-sm" onClick={onCancel} disabled={saving}>Отмена</button>
      </div>
    </form>
  );
}

export function MealTypeInlineChips({
  value,
  disabled,
  onChange,
}: {
  value: string | null | undefined;
  disabled?: boolean;
  onChange: (mealType: string | null) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setExpanded(false);
  }, [value]);

  if (value && !expanded) {
    const short =
      MEAL_TYPE_SHORT_LABELS[value as keyof typeof MEAL_TYPE_SHORT_LABELS] ??
      MEAL_TYPE_LABELS[value as keyof typeof MEAL_TYPE_LABELS] ??
      value;
    const full = MEAL_TYPE_LABELS[value as keyof typeof MEAL_TYPE_LABELS] ?? short;
    return (
      <button
        type="button"
        disabled={disabled}
        className={`meal-type-badge ${mealTypeBadgeClass(value)}`}
        title={`${full} — нажмите, чтобы сменить`}
        aria-label={`${full}, сменить приём пищи`}
        onClick={() => setExpanded(true)}
      >
        {short}
      </button>
    );
  }

  return (
    <div className="meal-type-chips" role="group" aria-label="Приём пищи">
      {(Object.entries(MEAL_TYPE_SHORT_LABELS) as Array<[string, string]>).map(([type, label]) => {
        const active = value === type;
        const full = MEAL_TYPE_LABELS[type as keyof typeof MEAL_TYPE_LABELS] ?? label;
        return (
          <button
            key={type}
            type="button"
            disabled={disabled}
            title={full}
            aria-label={full}
            aria-pressed={active}
            className={`meal-type-chip ${active ? "meal-type-chip-active" : "meal-type-chip-idle"}`}
            onClick={() => {
              onChange(type);
              setExpanded(false);
            }}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

export function MealTimeInlineEdit({
  entry,
  timezone,
  disabled,
  onChange,
}: {
  entry: MealEntry;
  timezone?: string | null;
  disabled?: boolean;
  onChange: (eatenAt: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [nudgeOpen, setNudgeOpen] = useState(false);
  const longPressRef = useRef<number | null>(null);
  const longPressFiredRef = useRef(false);
  const when = entry.eatenAt ?? entry.createdAt;
  const display = formatTimeShort(when, timezone);
  const timeValue = toTimeInputValue(when, timezone);

  useEffect(() => {
    setExpanded(false);
    setNudgeOpen(false);
  }, [when]);

  useEffect(() => {
    return () => {
      if (longPressRef.current != null) window.clearTimeout(longPressRef.current);
    };
  }, []);

  function shiftMinutes(delta: number) {
    const base = dateKeyAndTimeToIso(entry.date, timeValue, timezone);
    if (!base) return;
    const d = new Date(base);
    d.setMinutes(d.getMinutes() + delta);
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    const eatenAt = dateKeyAndTimeToIso(entry.date, `${hh}:${mm}`, timezone);
    if (eatenAt) onChange(eatenAt);
    setNudgeOpen(false);
  }

  function clearLongPress() {
    if (longPressRef.current != null) {
      window.clearTimeout(longPressRef.current);
      longPressRef.current = null;
    }
  }

  if (nudgeOpen && !expanded) {
    return (
      <span className="inline-flex items-center gap-1">
        <button
          type="button"
          className="meal-time-badge"
          disabled={disabled}
          title="Минус 15 минут"
          onClick={() => shiftMinutes(-15)}
        >
          −15
        </button>
        <button
          type="button"
          className="meal-time-badge"
          disabled={disabled}
          title="Точное время"
          onClick={() => {
            setNudgeOpen(false);
            setExpanded(true);
          }}
        >
          {display}
        </button>
        <button
          type="button"
          className="meal-time-badge"
          disabled={disabled}
          title="Плюс 15 минут"
          onClick={() => shiftMinutes(15)}
        >
          +15
        </button>
      </span>
    );
  }

  if (!expanded) {
    return (
      <button
        type="button"
        disabled={disabled}
        className="meal-time-badge"
        title="Время приёма — нажмите, чтобы изменить; удерживайте ±15 мин"
        aria-label={`Время ${display}, изменить`}
        onClick={() => {
          if (longPressFiredRef.current) {
            longPressFiredRef.current = false;
            return;
          }
          setExpanded(true);
        }}
        onPointerDown={() => {
          longPressFiredRef.current = false;
          clearLongPress();
          longPressRef.current = window.setTimeout(() => {
            longPressRef.current = null;
            longPressFiredRef.current = true;
            setNudgeOpen(true);
          }, 420);
        }}
        onPointerUp={clearLongPress}
        onPointerLeave={clearLongPress}
        onPointerCancel={clearLongPress}
      >
        {display}
      </button>
    );
  }

  return (
    <input
      type="time"
      className="meal-time-input"
      value={timeValue}
      disabled={disabled}
      autoFocus
      aria-label="Время приёма пищи"
      onChange={(event) => {
        const eatenAt = dateKeyAndTimeToIso(entry.date, event.target.value, timezone);
        if (eatenAt) {
          onChange(eatenAt);
          setExpanded(false);
        }
      }}
      onBlur={() => setExpanded(false)}
      onKeyDown={(event) => {
        if (event.key === "Escape") setExpanded(false);
      }}
    />
  );
}
