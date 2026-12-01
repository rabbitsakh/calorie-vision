"use client";

import { useState } from "react";
import { DayTemplates } from "@/components/DayTemplates";
import { FavoriteFoods } from "@/components/FavoriteFoods";
import { QuickAddMeals } from "@/components/QuickAddMeals";
import { RecipeBuilder } from "@/components/RecipeBuilder";
import { Sheet } from "@/components/ds/ui";

export type MyFoodTab = "recent" | "favorites" | "templates" | "recipes";

const TABS: { id: MyFoodTab; label: string }[] = [
  { id: "recent", label: "Недавнее" },
  { id: "favorites", label: "Избранное" },
  { id: "templates", label: "Шаблоны" },
  { id: "recipes", label: "Рецепты" },
];

type MyFoodSheetProps = {
  open: boolean;
  selectedDate: string;
  refreshKey?: number;
  initialTab?: MyFoodTab;
  onClose: () => void;
  onSaved: () => void;
};

export function MyFoodSheet({
  open,
  selectedDate,
  refreshKey = 0,
  initialTab = "recent",
  onClose,
  onSaved,
}: MyFoodSheetProps) {
  const [tab, setTab] = useState<MyFoodTab>(initialTab);
  const [query, setQuery] = useState("");

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Моё"
      hint="Повтор в текущий приём. «…» — другой приём и порция."
      testId="my-food-sheet"
      aboveTabs
      initialFocus="field"
      liftForKeyboard
      panelClassName="max-h-[92vh]"
    >
      <label className="mb-3 block text-xs text-[var(--muted)]">
        Поиск по названию
        <input
          className="mt-1 w-full rounded-xl border border-[var(--border-quiet)] bg-[var(--card)] px-3 py-2 text-base text-[var(--foreground)]"
          value={query}
          placeholder="Овсянка"
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <div className="cv-segment-tabs cv-segment-tabs--4 mb-3" role="tablist" aria-label="Моё">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`chip min-h-11 ${tab === item.id ? "chip-active" : ""}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {tab === "recent" ? (
        <QuickAddMeals
          selectedDate={selectedDate}
          refreshKey={refreshKey}
          onSaved={onSaved}
          embedded
          nameQuery={query}
          intoCurrentMeal
        />
      ) : null}
      {tab === "favorites" ? (
        <FavoriteFoods
          selectedDate={selectedDate}
          onSaved={onSaved}
          embedded
          nameQuery={query}
          quickAdd
        />
      ) : null}
      {tab === "templates" ? (
        <DayTemplates
          selectedDate={selectedDate}
          refreshKey={refreshKey}
          onSaved={onSaved}
          nameQuery={query}
        />
      ) : null}
      {tab === "recipes" ? (
        <RecipeBuilder
          selectedDate={selectedDate}
          onSaved={onSaved}
          onLoggedToDiary={onSaved}
          embedded
        />
      ) : null}
    </Sheet>
  );
}
