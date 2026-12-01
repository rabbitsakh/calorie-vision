"use client";

import { useEffect, useState } from "react";
import {
  RAINBOW_LABELS,
  RAINBOW_ORDER,
  rainbowCaption,
  rainbowColors,
  type RainbowColor,
  type RainbowMeal,
} from "@/lib/food-rainbow";
import { withBasePath } from "@/lib/paths";
import "@/styles/ideas-plate.css";

type RainbowWeekCardProps = {
  endDate: string;
  /** Короткая мозаика в прогрессе дня. Прячется, пока ни одного цвета. */
  compact?: boolean;
  /** Готовые записи для превью и e2e. Сеть не дергается. */
  previewMeals?: RainbowMeal[];
};

function Mosaic({ meals, compact }: { meals: RainbowMeal[]; compact?: boolean }) {
  const found = rainbowColors(meals);
  const count = RAINBOW_ORDER.filter((color) => found.has(color)).length;
  if (compact && count === 0) return null;
  return (
    <section
      className={compact ? "rainbow-week rainbow-week--compact" : "rainbow-week"}
      aria-label="Радуга недели"
      data-testid={compact ? "rainbow-week-compact" : "rainbow-week"}
    >
      {compact ? null : <p className="rainbow-week__title">Радуга недели</p>}
      <div className="rainbow-week__cells">
        {RAINBOW_ORDER.map((color) => (
          <RainbowCell key={color} color={color} on={found.has(color)} />
        ))}
      </div>
      <p className="rainbow-week__caption">{rainbowCaption(count)}</p>
    </section>
  );
}

function RainbowCell({ color, on }: { color: RainbowColor; on: boolean }) {
  const label = RAINBOW_LABELS[color];
  return (
    <div
      className={`rainbow-week__cell rainbow-week__cell--${color}${on ? " rainbow-week__cell--on" : ""}`}
      aria-label={on ? `${label}: есть` : `${label}: пока нет`}
    >
      <span className="rainbow-week__mark" aria-hidden />
      <span>{label}</span>
    </div>
  );
}

export function RainbowWeekCard({ endDate, compact = false, previewMeals }: RainbowWeekCardProps) {
  const preview = previewMeals !== undefined;
  const [meals, setMeals] = useState<RainbowMeal[] | null>(previewMeals ?? null);

  useEffect(() => {
    if (preview) return;
    let cancelled = false;
    setMeals(null);
    void (async () => {
      try {
        const response = await fetch(withBasePath(`/api/meals?weekEnd=${endDate}`));
        if (!response.ok) return;
        const data = (await response.json()) as { meals?: RainbowMeal[] };
        if (!cancelled) setMeals(data.meals ?? []);
      } catch {
        if (!cancelled) setMeals(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [endDate, preview]);

  const shown = preview ? previewMeals : meals;
  if (!shown) return null;
  return <Mosaic meals={shown} compact={compact} />;
}
