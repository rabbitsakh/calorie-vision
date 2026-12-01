"use client";

import { useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { DayCard, type DayCardFacts } from "@/components/DayCard";
import { DayProgressSheet } from "@/components/DayProgressCard";

const TODAY = "2026-12-01";

const TODAY_FACTS: DayCardFacts = {
  calories: 1240,
  calorieTarget: 2100,
  protein: 62,
  proteinTarget: 120,
  fat: 38,
  fatTarget: 70,
  carbs: 140,
  carbsTarget: 230,
  waterMl: 700,
  waterTarget: 2500,
};

const PAST_FACTS: DayCardFacts = {
  calories: 1980,
  calorieTarget: 2100,
  protein: 90,
  proteinTarget: 120,
  fat: 60,
  fatTarget: 70,
  carbs: 210,
  carbsTarget: 230,
  waterMl: 1800,
  waterTarget: 2500,
};

export function TodayZonesPreview() {
  const past = useSearchParams().get("day") === "past";
  const selected = past ? "2026-11-30" : TODAY;
  const facts = past ? PAST_FACTS : TODAY_FACTS;
  const [open, setOpen] = useState(false);
  const openRef = useRef<HTMLButtonElement>(null);

  return (
    <main className="mx-auto flex w-full max-w-[390px] flex-col px-3 py-3">
      <section aria-label="Сейчас">
        <DayCard
          selectedDate={selected}
          today={TODAY}
          facts={facts}
          action={
            <button type="button" className="btn btn-primary">
              Записать обед
            </button>
          }
        />
      </section>
      <section aria-label="Дневник" data-testid="zone-diary">
        <h2 className="px-1 text-base font-semibold">Лента дня</h2>
        <p className="px-1 text-sm text-[var(--muted)]">Завтрак ещё не записан</p>
      </section>
      <button
        ref={openRef}
        type="button"
        className="day-progress__open mt-3"
        data-testid="day-progress-open"
        onClick={() => setOpen(true)}
      >
        <span className="day-progress__title">Прогресс дня</span>
        <span className="day-progress__line">
          <span>Вода 0,7 из 2,5 л</span>
          <span>Квесты 0/2</span>
          <span>Серия 3 дня</span>
        </span>
      </button>
      <DayProgressSheet open={open} onClose={() => setOpen(false)} openerRef={openRef}>
        <section className="day-progress-section">
          <h3>Квесты</h3>
          <p>Записать приём</p>
        </section>
        <section className="day-progress-section">
          <h3>Челлендж недели</h3>
          <p>Три дня с белком</p>
        </section>
        <section className="day-progress-section">
          <h3>Серия</h3>
          <p>3 дня</p>
        </section>
        <section className="day-progress-section">
          <h3>Привычки</h3>
          <p>Вода и еда</p>
        </section>
        <section className="day-progress-section">
          <h3>Заметка дня</h3>
          <p>Пока пусто</p>
        </section>
        <section className="day-progress-section">
          <h3>Покупки</h3>
          <p>Список на неделю</p>
        </section>
      </DayProgressSheet>
    </main>
  );
}
