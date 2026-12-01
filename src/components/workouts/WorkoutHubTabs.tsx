"use client";

import { useState } from "react";
import { GYM_HUB_TABS, hubTabForTour, type GymHubTab } from "@/lib/workouts/hub-tabs";

/** Три раздела зала. Туры programs/coach открывают «Программы», muscles — «Сегодня». */
export function WorkoutHubTabs({ initialTour = null }: { initialTour?: string | null }) {
  const [tab, setTab] = useState<GymHubTab>(hubTabForTour(initialTour) ?? "today");

  return (
    <div>
      <div className="cv-segment-tabs cv-segment-tabs--3" role="tablist" aria-label="Раздел зала">
        {GYM_HUB_TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            data-testid={`hub-tab-${item.id}`}
            data-tour={item.id === "today" ? "gym-today" : item.id === "programs" ? "gym-programs" : undefined}
            aria-selected={tab === item.id}
            className={`chip min-h-11 ${tab === item.id ? "chip-active" : ""}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p className="mt-4 text-sm text-[var(--foreground)]" data-testid="hub-panel">
        {tab === "today" ? "Сегодня: тренировка дня" : null}
        {tab === "history" ? "История тренировок" : null}
        {tab === "programs" ? "Программы и поиск упражнений" : null}
      </p>
    </div>
  );
}
