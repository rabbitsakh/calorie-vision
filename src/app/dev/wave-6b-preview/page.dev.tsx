"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { CollectionBoard, type CollectionModel } from "@/components/CollectionBoard";
import { DaySwipeRegion } from "@/components/DaySwipeRegion";
import { MorningCard } from "@/components/MorningCard";
import { WaterDrinkMark, WaterDrinkPicker } from "@/components/WaterDrinkPicker";
import { describeSeason, seasonStateOn } from "@/lib/collection-seasons";
import { COLLECTION_ITEMS } from "@/lib/collection-sets";
import { buildWorkoutShareCard } from "@/lib/workouts/share-card";
import { renderWorkoutSharePng } from "@/lib/workouts/share-card-draw";
import { formatPlateSide, layoutPlates } from "@/lib/workouts/plates";
import type { WaterDrink } from "@/lib/water-drink";

const SHARE = buildWorkoutShareCard({
  date: "2026-12-01",
  elapsedSec: 52 * 60 + 10,
  totalLoad: 4320,
  completedSets: 14,
  totalSets: 16,
  records: [
    {
      name: "Жим штанги лёжа",
      prs: { kind: "strength", heaviestKg: 80, heaviestReps: 5, bestSetVolume: 400, estimated1Rm: 93.3 },
    },
  ],
});

function seasonModel(): CollectionModel {
  const winter = seasonStateOn("2026-12-15")!;
  const seasonal = COLLECTION_ITEMS.filter((item) => item.seasonal);
  return {
    odds: "",
    dustCost: 10,
    season: {
      key: winter.season.key,
      title: winter.season.title,
      start: winter.start,
      end: winter.end,
      active: winter.active,
      daysLeft: winter.daysLeft,
      summary: describeSeason(
        winter,
        seasonal.map((item) => item.title),
      ),
      items: seasonal.map((item) => ({
        key: item.key,
        title: null,
        previewTitle: item.title,
        rarity: item.rarity === "legendary" ? "legendary" : item.rarity,
        owned: false,
        unseen: false,
        equipped: false,
      })),
    },
    sets: [
      {
        key: "fruits",
        title: "Фрукты",
        filled: 2,
        total: 8,
        dust: 1,
        items: [],
        completion: null,
      },
    ],
    wardrobe: [],
  };
}

function Screen() {
  const params = useSearchParams();
  const screen = params.get("screen") ?? "morning";
  const [drink, setDrink] = useState<WaterDrink>("tea");
  const [shareUrl, setShareUrl] = useState<string | null>(null);

  useEffect(() => {
    if (screen !== "share") return;
    let url = "";
    void renderWorkoutSharePng(SHARE).then((blob) => {
      url = URL.createObjectURL(blob);
      setShareUrl(url);
    });
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [screen]);

  return (
    <main className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      {screen === "swipe" ? (
        <DaySwipeRegion date="2026-12-01" today="2026-12-01" onDateChange={() => {}} hintPreview="peek">
          <section className="px-3 py-4" data-testid="swipe-day">
            <p className="ds-eyebrow">Сегодня</p>
            <h1 className="font-display text-2xl">1 декабря</h1>
            <p className="mt-2 text-sm text-[var(--muted-strong)]">Дневник на месте. Край вчерашнего дня выглядывает слева.</p>
          </section>
        </DaySwipeRegion>
      ) : null}
      {screen === "swipe-text" ? (
        <DaySwipeRegion date="2026-12-01" today="2026-12-01" onDateChange={() => {}} hintPreview="text">
          <section className="px-3 py-4">
            <h1 className="font-display text-2xl">1 декабря</h1>
          </section>
        </DaySwipeRegion>
      ) : null}
      {screen === "morning" ? (
        <MorningCard
          today="2026-12-01"
          preview={{ weightKg: 82.4, glassMl: 250, workoutName: "Грудь и спина" }}
        />
      ) : null}
      {screen === "water" ? (
        <section className="flex flex-col gap-3 px-3 py-4" data-testid="water-drinks">
          <h1 className="font-display text-xl">Вода сегодня</h1>
          <WaterDrinkPicker value={drink} onChange={setDrink} />
          <button type="button" className="min-h-11 text-left text-sm font-semibold text-[var(--accent-ink)]">
            Это с калориями
          </button>
          <ul>
            <li className="flex min-h-11 items-center gap-2 text-sm">
              <WaterDrinkMark drink="tea" />
              08:10 · Чай · 250 мл
            </li>
            <li className="flex min-h-11 items-center gap-2 text-sm">
              <WaterDrinkMark drink={null} />
              09:40 · Вода · 350 мл
            </li>
          </ul>
        </section>
      ) : null}
      {screen === "plates" ? (
        <section className="px-3 py-4" data-testid="plate-hint">
          <p className="gym-set-label">Килограммы</p>
          <p className="font-display text-3xl tabular-nums">62,5</p>
          <p className="gym-plate-hint">{formatPlateSide(layoutPlates(62.5))}</p>
          <p className="gym-plate-hint mt-3">{formatPlateSide(layoutPlates(61))}</p>
          <button type="button" className="gym-plate-toggle">
            Блины
          </button>
        </section>
      ) : null}
      {screen === "share" ? (
        <section className="px-3 py-4" data-testid="workout-share">
          <h1 className="font-display text-xl">Итог тренировки</h1>
          <button type="button" className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-[var(--accent)] px-4 font-semibold text-white">
            Поделиться
          </button>
          {shareUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img alt="Карточка тренировки" className="mt-4 w-full rounded-2xl" src={shareUrl} />
          ) : null}
        </section>
      ) : null}
      {screen === "season" ? (
        <div className="px-3 py-4">
          <CollectionBoard model={seasonModel()} />
        </div>
      ) : null}
    </main>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}
