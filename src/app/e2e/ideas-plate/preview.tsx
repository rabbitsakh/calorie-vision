"use client";

import { useEffect } from "react";
import { BottomComposer } from "@/components/BottomComposer";
import { FoodConfirmCard } from "@/components/FoodConfirmCard";
import { MealPlateMark } from "@/components/MealPlateMark";
import { RainbowWeekCard } from "@/components/RainbowWeekCard";
import type { RecognitionResponse } from "@/types";
import type { UsualMealSuggestion } from "@/lib/usual-meal";

const SALAD: RecognitionResponse = {
  imagePath: "",
  recognition: {
    dishName: "Салат с курицей и рисом",
    calories: 540,
    protein: 32,
    fat: 14,
    carbs: 48,
    fiber: 4,
    portionGrams: 380,
    confidence: 0.8,
  },
};

const USUAL: UsualMealSuggestion = {
  name: "борщ",
  count: 3,
  hour: 13,
  calories: 320,
  protein: 12,
  fat: 8,
  carbs: 30,
  fiber: 4,
  sugar: null,
  portionGrams: 300,
};

const FULL_WEEK = [
  { name: "огурец" },
  { name: "помидор" },
  { name: "банан" },
  { name: "морковь" },
  { name: "черника" },
];

export function IdeasPlatePreview({ screen, theme }: { screen: string; theme: "light" | "dark" }) {
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  if (screen === "plate") {
    return (
      <main className="min-h-screen bg-[var(--background)] px-3 py-4 text-[var(--foreground)]">
        <article className="meal-card bg-[var(--card)] p-3">
          <h1 className="font-display text-base font-semibold">Салат с курицей и рисом</h1>
          <MealPlateMark
            input={{
              name: "Обед",
              items: [
                { name: "салат", grams: 150, fiber: 3 },
                { name: "курица", grams: 120, protein: 28 },
                { name: "рис", grams: 150, carbs: 40 },
              ],
            }}
          />
        </article>
        <article className="meal-card mt-3 bg-[var(--card)] p-3" data-testid="cake-card">
          <h2 className="font-display text-base font-semibold">Торт</h2>
          <MealPlateMark input={{ name: "Торт наполеон", calories: 450, protein: 5, fat: 22, carbs: 48 }} />
          <p className="text-sm text-[var(--muted-strong)]">Без тарелки — уверенность низкая</p>
        </article>
      </main>
    );
  }

  if (screen === "rainbow") {
    return (
      <main className="flex min-h-screen flex-col gap-4 bg-[var(--background)] px-3 py-4">
        <RainbowWeekCard endDate="2026-12-02" previewMeals={[]} />
        <RainbowWeekCard endDate="2026-12-02" previewMeals={FULL_WEEK} />
      </main>
    );
  }

  if (screen === "composer") {
    return (
      <main className="min-h-screen bg-[var(--background)] px-3 py-4">
        <h1 className="mb-3 font-display text-lg text-[var(--foreground)]">Сегодня</h1>
        <BottomComposer date="2026-12-02" previewUsual={USUAL} />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[var(--background)] px-3 py-4">
      <FoodConfirmCard
        result={SALAD}
        selectedDate="2026-12-02"
        allergens={false}
        draft={false}
        lookup={false}
        onCancel={() => {}}
        onSaved={() => {}}
      />
    </main>
  );
}
