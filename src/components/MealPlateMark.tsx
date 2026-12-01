"use client";

import { useState } from "react";
import { HungerScale } from "@/components/HungerScale";
import { plateBalance, plateIsVisible, type PlateInput, type PlateItem } from "@/lib/food-plate";
import { hungerCaption } from "@/lib/hunger-scale";
import { decodeHtmlEntities } from "@/lib/html-text";
import { withBasePath } from "@/lib/paths";
import type { MealEntry } from "@/types";
import "@/styles/ideas-plate.css";

function polar(cx: number, cy: number, radius: number, deg: number): [number, number] {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [cx + radius * Math.cos(rad), cy + radius * Math.sin(rad)];
}

function wedge(start: number, end: number, fill: number): string {
  const radius = 46 * Math.max(0, Math.min(1, fill));
  if (radius < 1) return "";
  const [sx, sy] = polar(50, 50, radius, start);
  const [ex, ey] = polar(50, 50, radius, end);
  const large = end - start > 180 ? 1 : 0;
  return `M 50 50 L ${sx} ${sy} A ${radius} ${radius} 0 ${large} 1 ${ex} ${ey} Z`;
}

const SECTORS = [
  { key: "vegetables", label: "овощи", start: 0, end: 180, target: 0.5, color: "var(--accent)" },
  { key: "protein", label: "белок", start: 180, end: 270, target: 0.25, color: "var(--accent-protein-fill)" },
  { key: "side", label: "гарнир", start: 270, end: 360, target: 0.25, color: "var(--accent-carbs-fill)" },
] as const;

/** Компактная тарелка на карточке приёма. При низкой уверенности ничего не рисует. */
export function MealPlateMark({ input }: { input: PlateInput }) {
  const plate = plateBalance(input);
  if (!plateIsVisible(plate)) return null;
  const shares = {
    vegetables: plate.vegetables,
    protein: plate.protein,
    side: plate.side,
  };

  return (
    <div className="meal-plate" data-testid="meal-plate">
      <svg className="meal-plate__svg" viewBox="0 0 100 100" role="img" aria-label="Тарелка: овощи, белок, гарнир">
        <circle cx="50" cy="50" r="46" fill="none" stroke="var(--muted)" strokeWidth="2" />
        {SECTORS.map((sector) => {
          const share = shares[sector.key];
          const path = wedge(sector.start, sector.end, share / sector.target);
          if (!path) return null;
          return <path key={sector.key} d={path} fill={sector.color} />;
        })}
      </svg>
      <div className="meal-plate__copy">
        <p className="meal-plate__legend">
          {SECTORS.map((sector) => (
            <span key={sector.key} data-testid={`plate-label-${sector.key}`}>
              <span className={`meal-plate__swatch meal-plate__swatch--${sector.key}`} aria-hidden />
              {sector.label}
              {sector.key === "side" ? "" : " · "}
            </span>
          ))}
        </p>
        {plate.hint ? <p className="meal-plate__hint">{plate.hint}</p> : null}
      </div>
    </div>
  );
}

function plateInputFromEntry(entry: MealEntry, items?: PlateItem[]): PlateInput {
  return {
    name: decodeHtmlEntities(entry.dishName),
    calories: entry.calories,
    protein: entry.protein,
    fat: entry.fat,
    carbs: entry.carbs,
    fiber: entry.fiber,
    grams: entry.portionGrams,
    ...(items && items.length > 0 ? { items } : {}),
  };
}

/** Тарелка и подпись голода на карточке. Плашка «до еды» живёт несколько секунд. */
export function MealEntryMarks({
  entry,
  offerHunger = false,
  items,
  patchIds,
}: {
  entry: MealEntry;
  offerHunger?: boolean;
  items?: PlateItem[];
  /** Одно фото — голод пишется на все позиции сразу. */
  patchIds?: string[];
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const before = picked ?? entry.hungerBefore ?? null;
  const caption = hungerCaption(before, entry.hungerAfter);

  async function pick(value: number) {
    setPicked(value);
    const ids = patchIds && patchIds.length > 0 ? patchIds : [entry.id];
    try {
      const responses = await Promise.all(
        ids.map((id) =>
          fetch(withBasePath(`/api/meals/${id}`), {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ hungerBefore: value }),
          }),
        ),
      );
      if (responses.some((response) => !response.ok)) setPicked(null);
    } catch {
      setPicked(null);
    }
  }

  return (
    <>
      <MealPlateMark input={plateInputFromEntry(entry, items)} />
      {caption ? <p className="meal-hunger">{caption}</p> : null}
      {offerHunger && before == null ? (
        <HungerScale
          before={null}
          after={null}
          onBefore={(value) => void pick(value)}
          onAfter={() => {}}
          beforeOnly
          beforeLegend="Голод до еды?"
        />
      ) : null}
    </>
  );
}
