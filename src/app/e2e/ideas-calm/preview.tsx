"use client";

import { useLayoutEffect } from "react";
import { DayCard } from "@/components/DayCard";
import { MobileTabBar } from "@/components/MobileTabBar";
import { WeekStories } from "@/components/WeekStories";
import { WeeklyReportCard } from "@/components/WeeklyReportCard";
import { patchCalm, saveHideNumbers, useCalmPrefs } from "@/components/use-calm-prefs";
import { buildWeekStories } from "@/lib/week-stories";

const REPORT = {
  weekLabel: "1–7 июня",
  daysLogged: 4,
  avgCalories: 1680,
  avgWaterMl: 1400,
  calorieTarget: 2100,
  insights: ["Спокойная неделя"],
  topFoods: [],
  closestToTarget: { date: "2026-06-03", calories: 1840, diff: 260 },
  hardestDay: { date: "2026-06-05", calories: 2400, diff: 300 },
};

const SLIDES_INPUT = {
  weekStart: "2026-06-01",
  weekEnd: "2026-06-07",
  closest: REPORT.closestToTarget,
  calorieTarget: 2100,
  streak: 6,
  avgWaterMl: 1400,
  outfits: [{ title: "Дождевик", earnedAt: "2026-06-04" }],
  rainbowCount: 3,
  hideNumbers: false,
};

const SLIDES = buildWeekStories({ ...SLIDES_INPUT, hideNumbers: true });

export function IdeasCalmPreview({
  screen,
  theme,
  hide,
  newbie,
}: {
  screen: string;
  theme: "light" | "dark";
  hide: boolean;
  newbie: boolean;
}) {
  const calm = useCalmPrefs();

  useLayoutEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.classList.toggle("theme-dark", theme === "dark");
    document.documentElement.style.colorScheme = theme;
    patchCalm({
      hideNumbers: hide,
      revealGym: newbie ? false : true,
      revealQuests: newbie ? false : true,
      revealWardrobe: newbie ? false : true,
    });
  }, [hide, newbie, theme]);

  if (screen === "nav") {
    return (
      <main className="flex min-h-screen flex-col bg-[var(--background)] text-[var(--foreground)]">
        <h1 className="px-4 pt-6 font-display text-xl">Сегодня</h1>
        {newbie ? <p className="px-4 pt-2 text-sm text-[var(--muted)]">Откроется после первой записи</p> : null}
        <div className="mt-auto">
          <MobileTabBar date="2026-06-03" showAdd={false} />
        </div>
      </main>
    );
  }

  if (screen === "stories") {
    return (
      <main className="min-h-screen bg-[var(--background)]">
        <WeekStories slides={hide ? SLIDES : buildWeekStories(SLIDES_INPUT)} onClose={() => {}} />
      </main>
    );
  }

  if (screen === "report") {
    return (
      <main className="min-h-screen bg-[var(--background)] px-3 py-4 text-[var(--foreground)]">
        <WeeklyReportCard endDate="2026-06-06" today="2026-06-09" preview={REPORT} />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[var(--background)] px-3 py-4 text-[var(--foreground)]">
      <section aria-label="Я" className="mb-4 rounded-2xl bg-[var(--card)] p-4">
        <h1 className="text-base font-semibold">Я</h1>
        <label className="mt-3 flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            data-testid="hide-numbers-toggle"
            checked={calm.hideNumbers}
            onChange={(event) => {
              void saveHideNumbers(event.target.checked);
            }}
          />
          <span>
            <span className="block text-sm font-medium">Без цифр</span>
            <span className="block text-xs text-[var(--muted)]">
              Вместо калорий — тарелка и мало / норма / много. Точные числа — по тапу.
            </span>
          </span>
        </label>
      </section>
      <DayCard
        selectedDate="2026-06-03"
        today="2026-06-03"
        facts={{
          calories: 1234,
          calorieTarget: 2100,
          protein: 70,
          proteinTarget: 120,
          fat: 40,
          fatTarget: 70,
          carbs: 140,
          carbsTarget: 220,
          waterMl: 800,
          waterTarget: 2000,
        }}
      />
    </main>
  );
}
