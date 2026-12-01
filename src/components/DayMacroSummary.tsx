"use client";

import { useState } from "react";
import { useCalmPrefs } from "@/components/use-calm-prefs";
import { energyAria, energyBand } from "@/lib/energy-display";
import {
  dayKcalRemainder,
  macroBarSegments,
} from "@/lib/juicy-diary";

type DayMacroSummaryProps = {
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  target: number | null;
};

function formatKcal(value: number): string {
  return Math.round(value).toLocaleString("ru-RU");
}

const LETTER_COLOR: Record<"protein" | "fat" | "carbs", string> = {
  protein: "var(--accent-protein)",
  fat: "var(--accent-fat)",
  carbs: "var(--accent-carbs)",
};

const FILL_COLOR: Record<"protein" | "fat" | "carbs", string> = {
  protein: "var(--accent-protein-fill)",
  fat: "var(--accent-fat-fill)",
  carbs: "var(--accent-carbs-fill)",
};

/** Сводка дня: «из» цели, остаток и одна полоса БЖУ. */
export function DayMacroSummary({
  calories,
  protein,
  fat,
  carbs,
  target,
}: DayMacroSummaryProps) {
  const { hideNumbers } = useCalmPrefs();
  const [open, setOpen] = useState(false);
  const quiet = hideNumbers && !open;
  const band = energyBand({ eaten: calories, target });
  const segments = macroBarSegments(protein, fat, carbs);
  const remainder = target != null && target > 0 ? dayKcalRemainder(calories, target) : null;
  const summary = remainder
    ? `${formatKcal(calories)} из ${formatKcal(target!)} ккал, ${
        remainder.kind === "over" ? `сверх ${formatKcal(remainder.kcal)}` : `осталось ${formatKcal(remainder.kcal)}`
      }`
    : `${formatKcal(calories)} ккал`;

  return (
    <section className="d3-day-summary" aria-label={quiet ? energyAria(calories, band.word) : summary}>
      <button
        type="button"
        className="d3-day-summary-line min-h-11 border-0 bg-transparent p-0 text-left text-inherit"
        onClick={() => {
          if (quiet) setOpen(true);
        }}
      >
        <span className="ds-number-lg">{quiet ? band.word : formatKcal(calories)}</span>
        {quiet ? (
          <span className="d3-day-summary-of"> тарелка</span>
        ) : target != null && target > 0 ? (
          <span className="d3-day-summary-of"> из {formatKcal(target)} ккал</span>
        ) : (
          <span className="d3-day-summary-of"> ккал</span>
        )}
      </button>
      {remainder && !quiet ? (
        <p
          className={`d3-day-summary-left${remainder.kind === "over" ? " is-over" : ""}`}
        >
          {remainder.kind === "over"
            ? `сверх ${formatKcal(remainder.kcal)}`
            : `осталось ${formatKcal(remainder.kcal)}`}
        </p>
      ) : null}
      <div className="d3-macro-track" aria-hidden="true">
        {segments.map((segment) =>
          segment.share > 0 ? (
            <span
              key={segment.key}
              style={{
                width: `${segment.share * 100}%`,
                background: FILL_COLOR[segment.key],
              }}
            />
          ) : null,
        )}
      </div>
      <p className="d3-macro-legend">
        {segments.map((segment, index) => (
          <span key={segment.key}>
            {index > 0 ? <span className="d3-macro-dot-sep"> · </span> : null}
            <span className="d3-macro-dot" style={{ background: FILL_COLOR[segment.key] }} />
            <span style={{ color: LETTER_COLOR[segment.key] }}>{segment.letter}</span>
            <span aria-label={`${segment.grams} г`}> {quiet ? "" : `${segment.grams} г`}</span>
          </span>
        ))}
      </p>
    </section>
  );
}
