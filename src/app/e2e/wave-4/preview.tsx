"use client";

import { useState } from "react";
import { DayTemplates } from "@/components/DayTemplates";
import { FoodAddModePicker } from "@/components/FoodAddModePicker";
import { buildMealTemplatePayload } from "@/lib/meal-template";
import { withBasePath } from "@/lib/paths";
import { FoodAddPanel } from "@/components/FoodAddPanel";
import { FoodConfirmCard } from "@/components/FoodConfirmCard";
import { MyFoodSheet } from "@/components/MyFoodSheet";
import { QuickLogStrip } from "@/components/QuickLogStrip";
import { WorkoutHubTabs } from "@/components/workouts/WorkoutHubTabs";
import { WorkoutRestTimerBanner } from "@/components/workouts/WorkoutRestTimer";
import type { RecognitionResponse } from "@/types";

const highResult: RecognitionResponse = {
  imagePath: "",
  recognition: {
    dishName: "Гречка с курицей",
    calories: 420,
    protein: 32,
    fat: 12,
    carbs: 48,
    portionGrams: 300,
    confidence: 0.92,
  },
};

function MealSetPreview() {
  const [key, setKey] = useState(0);
  const [inserted, setInserted] = useState(false);

  async function saveBreakfast() {
    await fetch(withBasePath("/api/day-templates"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Завтрак",
        ...buildMealTemplatePayload(
          [{ dishName: "Омлет", calories: 200, mealType: "BREAKFAST" }],
          "BREAKFAST",
        ),
      }),
    });
    setKey((value) => value + 1);
  }

  return (
    <main className="min-h-screen bg-[var(--background)] px-3 py-4">
      <h1 className="font-display text-lg">Завтрак</h1>
      <button type="button" className="my-3 min-h-11 rounded-xl bg-[var(--accent-soft)] px-3 font-semibold" onClick={() => void saveBreakfast()}>
        Сохранить как набор
      </button>
      <DayTemplates
        selectedDate="2026-12-02"
        refreshKey={key}
        onSaved={() => setInserted(true)}
      />
      {inserted ? <p data-testid="meal-set-inserted">вставлено</p> : null}
    </main>
  );
}

export function Wave4Preview({ screen, tour }: { screen: string; tour: string | null }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [picker, setPicker] = useState(screen === "add");

  if (screen === "confirm" || screen === "autosave") {
    return (
      <main className="min-h-screen bg-[var(--background)] px-3 py-4">
        <h1 className="mb-3 font-display text-lg">Сегодня</h1>
        <FoodConfirmCard
          result={highResult}
          selectedDate="2026-12-01"
          autoSaveConfident={screen === "autosave"}
          allergens={false}
          draft={false}
          onCancel={() => {}}
          onSaved={() => setSaved("сохранено")}
        />
        {saved ? <p data-testid="saved-flag">{saved}</p> : null}
      </main>
    );
  }

  if (screen === "text") {
    return (
      <main className="min-h-screen bg-[var(--background)] px-3 py-4">
        <FoodAddPanel selectedDate="2026-12-01" initialMode="text" onSaved={() => {}} />
      </main>
    );
  }

  if (screen === "yesterday") {
    return (
      <main className="min-h-screen bg-[var(--background)] px-3 py-4">
        <h1 className="mb-3 font-display text-lg">Сегодня</h1>
        <QuickLogStrip selectedDate="2026-12-01" refreshKey={0} mealCount={1} onSaved={() => setSaved("обновлено")} />
        {saved ? <p data-testid="day-refresh">{saved}</p> : null}
      </main>
    );
  }

  if (screen === "templates") {
    return <MealSetPreview />;
  }

  if (screen === "hub") {
    return (
      <main className="min-h-screen bg-[var(--background)] px-3 py-4">
        <h1 className="mb-3 font-display text-lg">Зал</h1>
        <WorkoutHubTabs initialTour={tour} />
      </main>
    );
  }

  if (screen === "rest") {
    return (
      <main className="cv-app-frame min-h-screen bg-[var(--background)] px-3 py-4">
        <h1 className="mb-3 font-display text-lg">Отдых</h1>
        <WorkoutRestTimerBanner
          restEndsAt={Date.now() + 90_000}
          restLeft={90}
          restSeconds={90}
          onSkip={() => {}}
          onAdd={() => {}}
          onSubtract={() => {}}
        />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[var(--background)] px-3 py-4">
      <h1 className="font-display text-lg">Сегодня</h1>
      <button type="button" className="mt-3 min-h-11 rounded-xl bg-[var(--accent-soft)] px-4 font-semibold" onClick={() => setOpen(true)}>
        Моё
      </button>
      {saved ? <p data-testid="logged-name">{saved}</p> : null}
      <MyFoodSheet
        open={open}
        selectedDate="2026-12-01"
        onClose={() => setOpen(false)}
        onSaved={() => setSaved("записано")}
      />
      {picker ? (
        <FoodAddModePicker
          selectedDate="2026-12-01"
          onSelect={() => setPicker(false)}
          onClose={() => setPicker(false)}
          onQuickLogged={() => {}}
        />
      ) : null}
    </main>
  );
}
