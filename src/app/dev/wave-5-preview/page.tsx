"use client";

import { useState } from "react";
import { ChartFrame } from "@/components/ChartFrame";
import { CollectionEntryLink } from "@/components/CollectionEntryLink";
import { HowCountedButton } from "@/components/HowCountedSheet";
import { MyPathSection } from "@/components/MyPathSection";
import { WaterScale } from "@/components/WaterScale";
import { WeeklyReportCard } from "@/components/WeeklyReportCard";
import { WeightForecastCard } from "@/components/WeightForecastCard";
import { StrengthWeekChart } from "@/components/workouts/StrengthWeekChart";
import { formatWorkoutMinutes } from "@/lib/workouts/period-summary";

const REPORT = {
  weekLabel: "24–30 ноября",
  daysLogged: 6,
  avgCalories: 1780,
  avgWaterMl: 1900,
  calorieTarget: 1900,
  insights: ["Шесть дней с записями. Среднее близко к цели."],
  topFoods: [{ dishName: "Овсянка", count: 4 }],
  closestToTarget: { date: "2026-11-28", calories: 1860, diff: 40 },
  hardestDay: { date: "2026-11-26", calories: 2300, diff: 400 },
};

const PATH = {
  streak: 7,
  freezeAvailable: true,
  chestsReady: 1,
  chestFilled: 3,
  sets: [
    { key: "fruits", title: "Фрукты", filled: 6, total: 8 },
    { key: "sport", title: "Спорт", filled: 3, total: 8 },
    { key: "sakhalin", title: "Сахалин", filled: 1, total: 8 },
  ],
  earned: ["Первый шаг", "Три дня подряд"],
  nextBadge: "Полсотни: 47 из 50",
  records: ["Жим лёжа 80 кг × 5"],
};

/** Кадры волны 5 без входа: прогресс, путь, вода и сила. */
export default function Wave5PreviewPage() {
  const [period, setPeriod] = useState<"7" | "30" | "90">("7");
  const workouts = period === "7" ? 2 : period === "30" ? 8 : 20;
  return (
    <main className="mx-auto flex w-full max-w-[390px] flex-col gap-4 bg-[var(--background)] p-4 text-[var(--foreground)]">
      <h1 className="font-display text-2xl font-semibold">Прогресс</h1>
      <section className="rounded-[var(--radius-lg)] border border-[var(--border-quiet)] bg-[var(--card)] p-3" aria-label="Прогресс дня">
        <p className="text-sm font-semibold">Ближайшая цель</p>
        <p className="mt-1 text-sm" data-testid="nearest-goal">
          Ещё 2 предмета до набора Фрукты
        </p>
        <WaterScale totalMl={1600} targetMl={2500} />
        <div className="mt-2 flex flex-wrap gap-3">
          <CollectionEntryLink />
          <HowCountedButton />
        </div>
      </section>

      <div className="flex gap-2" role="tablist" aria-label="Период статистики">
        {(
          [
            ["7", "7 дней"],
            ["30", "30 дней"],
            ["90", "90 дней"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={period === id}
            className={`chip min-h-11 ${period === id ? "chip-active" : ""}`}
            onClick={() => setPeriod(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {period === "7" ? (
        <section aria-label="Отчёт недели">
          <WeeklyReportCard endDate="2026-11-30" today="2026-12-01" preview={REPORT} />
        </section>
      ) : null}

      <WeightForecastCard
        today="2026-03-18"
        preview={{
          optimisticDate: "2026-05-06",
          cautiousDate: "2026-06-17",
          weeksObserved: 3,
          message: "по темпу за последние 3 недели",
        }}
      />

      <section className="stats-chart-block" data-testid="workout-period">
        <p className="text-sm font-semibold">Тренировки за период</p>
        <p className="mt-1 text-sm tabular-nums text-[var(--muted-strong)]">
          {workouts} {workouts === 2 ? "тренировки" : "тренировок"} · {formatWorkoutMinutes(workouts * 45)} · {workouts * 2400} кг
        </p>
      </section>

      <ChartFrame
        title="Калории"
        points={[
          { label: "24 ноя", value: "1700 ккал" },
          { label: "30 ноя", value: "1860 ккал" },
        ]}
      >
        <div className="flex h-24 items-end gap-2" aria-hidden>
          <div className="w-8 rounded-t bg-[var(--chart-line)]" style={{ height: "70%" }} />
          <div className="w-8 rounded-t bg-[var(--chart-line)]" style={{ height: "88%" }} />
        </div>
      </ChartFrame>

      <MyPathSection today="2026-12-01" snapshot={PATH} />

      <section id="plan-week" aria-label="План недели">
        <h2 className="text-lg font-bold">План недели</h2>
        <p className="mt-1 text-sm text-[var(--muted-strong)]">Покупки и раскладка дней — в этом разделе.</p>
        <a href="#plan-week" className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--accent-ink)]">
          План недели
        </a>
      </section>

      <StrengthWeekChart
        today="2026-03-18"
        sessions={[
          {
            date: "2026-02-02",
            kind: "strength",
            sets: [{ weightKg: 70, reps: 5, completed: true, setType: "working" }],
          },
          {
            date: "2026-03-02",
            kind: "strength",
            sets: [{ weightKg: 80, reps: 5, completed: true, setType: "working" }],
          },
        ]}
      />
    </main>
  );
}
