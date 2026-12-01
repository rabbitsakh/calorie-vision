"use client";

import { useSearchParams } from "next/navigation";
import { DayCard, type DayCardFacts } from "@/components/DayCard";
import { FoodAddHost } from "@/components/FoodAddHost";
import { HomeMasthead } from "@/components/HomeMasthead";
import { LeafChestStrip } from "@/components/LeafChestStrip";
import { MobileTabBar } from "@/components/MobileTabBar";
import { QuickLogStrip } from "@/components/QuickLogStrip";
import { WaterTracker } from "@/components/WaterTracker";
import { intakeCountLabel } from "@/lib/home-screen";
import type { LeafPublic } from "@/lib/leaf-chest";
import "@/styles/day-card.css";

const TODAY = "2026-12-01";

const BASE: DayCardFacts = {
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

function chest(ready: boolean): LeafPublic {
  return {
    line: ready ? "Три дня есть. Можно открывать." : "Ещё один день — и сундук твой.",
    sheetHint: ready ? "Сундук твой. Откроем?" : "Ещё один день — и сундук твой.",
    finePrint: "",
    filled: ready ? 3 : 2,
    ready,
    readyCount: ready ? 1 : 0,
    rarity: ready ? "common" : null,
    rarityLabel: ready ? "Обычный" : null,
    chestLook: "common",
    slots: [
      { state: "on", label: "пн" },
      { state: "on", label: "вт" },
      { state: ready ? "on" : "wait", label: ready ? "ср" : "" },
    ],
    spareLeaf: false,
    canSpendSpare: false,
    pendingNote: null,
  };
}

export function RedesignD2Preview() {
  const params = useSearchParams();
  const scene = params.get("scene") ?? "day";
  const facts: DayCardFacts =
    scene === "over"
      ? { ...BASE, calories: 2400, protein: 130, fat: 80, carbs: 260 }
      : scene === "empty"
        ? { ...BASE, calories: 0, protein: 0, fat: 0, carbs: 0, waterMl: 0 }
        : scene === "water"
          ? { ...BASE, waterMl: 2500 }
          : BASE;
  const meals = scene === "empty" ? 0 : 2;
  const ready = scene === "chest";

  return (
    <FoodAddHost date={TODAY} enabled>
      <div className="cv-app-frame">
        <main className="cv-app-main mx-auto flex w-full max-w-lg flex-col px-0 py-2">
          <HomeMasthead date={TODAY} streak={3} />
          <DayCard
            selectedDate={TODAY}
            today={TODAY}
            facts={facts}
            action={
              scene === "empty" ? (
                <button type="button" className="btn">
                  Сфоткать еду
                </button>
              ) : null
            }
          />
          <div className="home-pair">
            <WaterTracker
              selectedDate={TODAY}
              compact
              preview={{ totalMl: facts.waterMl, target: facts.waterTarget }}
            />
            <LeafChestStrip
              selectedDate={TODAY}
              today={TODAY}
              refreshKey={0}
              fixture={chest(ready)}
            />
          </div>
          <QuickLogStrip selectedDate={TODAY} refreshKey={0} mealCount={meals} onSaved={() => undefined} />
          <section className="day-zone px-3" aria-label="Дневник" data-testid="zone-diary">
            <div className="home-feed-head">
              <h2 className="ds-title">Лента дня</h2>
              <p className="ds-meta">{intakeCountLabel(meals)}</p>
            </div>
            <p className="ds-meta">{meals === 0 ? "Пока пусто" : "Записи этого дня — в ленте"}</p>
          </section>
        </main>
        <MobileTabBar date={TODAY} showAdd camera />
      </div>
    </FoodAddHost>
  );
}
