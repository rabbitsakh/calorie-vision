"use client";

import { useState } from "react";
import { DateNavBar } from "@/components/DateNavBar";
import { DailyLogEmpty } from "@/components/DailyLogEmpty";
import { DayMacroSummary } from "@/components/DayMacroSummary";
import { MealListRow, MealSectionHeader } from "@/components/DailyLogMealCards";
import { PlannedSlotRow } from "@/components/DayEventRow";
import { StatsView } from "@/components/StatsView";
import type { MealListItem } from "@/lib/meal-groups";
import type { MealEntry } from "@/types";

const TODAY = "2026-12-01";

const WEEK = [
  { date: "2026-11-25", calories: 1900 },
  { date: "2026-11-26", calories: 2400 },
  { date: "2026-11-27", calories: 0 },
  { date: "2026-11-28", calories: 1800 },
  { date: "2026-11-29", calories: 2100 },
  { date: "2026-11-30", calories: 1600 },
  { date: "2026-12-01", calories: 1240 },
];

function entry(partial: Partial<MealEntry> & Pick<MealEntry, "id" | "dishName" | "calories" | "mealType">): MealEntry {
  return {
    date: TODAY,
    protein: 28,
    fat: 14,
    carbs: 36,
    fiber: null,
    sugar: null,
    portionGrams: 200,
    confidence: 0.9,
    imagePath: null,
    mealGroupId: null,
    wasCorrected: false,
    originalDish: null,
    originalCalories: null,
    createdAt: "2026-12-01T08:40:00.000Z",
    eatenAt: "2026-12-01T08:40:00.000Z",
    recognitionSource: null,
    ...partial,
  };
}

const PHOTO = entry({
  id: "oats",
  dishName: "Овсянка с ягодами",
  calories: 320,
  mealType: "BREAKFAST",
  imagePath: "/fixtures/oats.jpg",
  recognitionSource: "gigachat",
});

const TEXT = entry({
  id: "soup",
  dishName: "Борщ",
  calories: 410,
  protein: 18,
  fat: 16,
  carbs: 42,
  mealType: "LUNCH",
  eatenAt: "2026-12-01T13:10:00.000Z",
  recognitionSource: "gigachat-lookup",
});

const BARCODE = entry({
  id: "yogurt",
  dishName: "Йогурт",
  calories: 140,
  protein: 8,
  fat: 4,
  carbs: 16,
  mealType: "SNACK",
  eatenAt: "2026-12-01T16:20:00.000Z",
  recognitionSource: "openfoodfacts-barcode",
});

function row(meal: MealEntry): MealListItem {
  return { kind: "single", entry: meal };
}

const noop = async () => {};

function DiaryScreen({
  over = false,
  withPhoto = true,
}: {
  over?: boolean;
  withPhoto?: boolean;
}) {
  const [date, setDate] = useState(TODAY);
  const [meals, setMeals] = useState<MealEntry[]>(withPhoto ? [PHOTO, TEXT, BARCODE] : [TEXT]);
  const [undo, setUndo] = useState<MealEntry | null>(null);
  const calories = meals.reduce((sum, meal) => sum + meal.calories, 0);
  const target = over ? 700 : 2100;

  return (
    <main className="mx-auto flex w-full max-w-[390px] flex-col gap-3 bg-[var(--background)] p-3 text-[var(--foreground)]">
      <h1 className="ds-display">Дневник</h1>
      <DateNavBar
        date={date}
        today={TODAY}
        onDateChange={setDate}
        dayCalories={WEEK}
        calorieTarget={2100}
      />
      <p data-testid="selected-date">{date}</p>
      <DayMacroSummary
        calories={over ? 980 : calories || 1240}
        protein={62}
        fat={38}
        carbs={140}
        target={target}
      />
      <MealSectionHeader section="BREAKFAST" count={1} calories={320} onSaveSet={() => {}} />
      {meals.map((meal) => (
        <MealListRow
          key={meal.id}
          item={row(meal)}
          onDelete={(id) => {
            const found = meals.find((item) => item.id === id) ?? null;
            setMeals((prev) => prev.filter((item) => item.id !== id));
            setUndo(found);
          }}
          onDeleteGroup={() => {}}
          onEdit={noop}
          onMealTypeChange={noop}
          onEatenAtChange={noop}
          onDuplicate={noop}
          onImageChange={() => {}}
        />
      ))}
      {undo ? (
        <div className="flex min-h-11 items-center justify-between gap-2 rounded-2xl bg-[var(--accent-ink)] px-3 py-2 text-sm text-white">
          <span>Удалено: {undo.dishName}</span>
          <button
            type="button"
            className="min-h-11 rounded-lg bg-white/20 px-3 text-xs font-semibold"
            onClick={() => {
              setMeals((prev) => [...prev, undo]);
              setUndo(null);
            }}
          >
            Отменить
          </button>
        </div>
      ) : null}
      <PlannedSlotRow
        slot={{
          key: "plan:DINNER",
          title: "Ужин",
          detail: "сфоткай или напиши ниже — запишу сюда",
          timeLabel: "19:00",
          actionLabel: "Сфоткать",
          action: { kind: "meal", mealType: "DINNER" },
        }}
      />
    </main>
  );
}

/** Кадры D3 без входа: дневник и тот же StatsView, что на /stats. */
export function RedesignD3Preview({ screen }: { screen: string }) {
  if (screen === "stats" || screen === "stats-few") {
    return (
      <main className="mx-auto w-full max-w-[390px] bg-[var(--background)] p-3 text-[var(--foreground)]">
        <h1 className="ds-display">Прогресс</h1>
        <StatsView endDate={TODAY} />
      </main>
    );
  }
  if (screen === "empty") {
    return (
      <main className="mx-auto w-full max-w-[390px] bg-[var(--background)] p-3">
        <DailyLogEmpty
          sceneFeed
          yesterdayHasMeals={false}
          yesterdayHasBreakfast={false}
          showCopyOptions={false}
          onToggleCopyOptions={() => {}}
          copying={false}
          copyError={null}
          onCopyYesterdayBreakfast={() => {}}
          onCopyYesterday={() => {}}
          onAddFood={() => {}}
        />
      </main>
    );
  }
  if (screen === "over") return <DiaryScreen over />;
  if (screen === "nophoto") return <DiaryScreen withPhoto={false} />;
  return <DiaryScreen />;
}
