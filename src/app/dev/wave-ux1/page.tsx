"use client";

import { InlineEdit } from "@/components/DailyLogInlineEdit";
import { LeafChestStrip } from "@/components/LeafChestStrip";
import { emptyLeafWorld, leafView, LEAF_PENDING_NOTE } from "@/lib/leaf-chest";
import type { MealEntry } from "@/types";

const meal: MealEntry = {
  id: "preview",
  date: "2026-12-01",
  dishName: "Гречка с курицей",
  calories: 420,
  protein: 32,
  fat: 9,
  carbs: 48,
  fiber: 6,
  sugar: 2,
  portionGrams: 250,
  confidence: null,
  imagePath: null,
  mealGroupId: null,
  mealType: "LUNCH",
  wasCorrected: false,
  originalDish: null,
  originalCalories: null,
  createdAt: "2026-12-01T12:00:00.000Z",
};

const pending = leafView(emptyLeafWorld(), "2026-12-01", LEAF_PENDING_NOTE);

export default function WaveUx1Preview() {
  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 bg-[var(--background)] p-4 text-[var(--foreground)]">
      <LeafChestStrip selectedDate="2026-12-01" today="2026-12-01" refreshKey={0} fixture={pending} />
      <InlineEdit entry={meal} timezone="Europe/Moscow" onSave={async () => undefined} onCancel={() => undefined} />
    </main>
  );
}
