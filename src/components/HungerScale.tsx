"use client";

import { HUNGER_LEVELS } from "@/lib/hunger-scale";
import "@/styles/ideas-plate.css";

type HungerScaleProps = {
  before: number | null;
  after: number | null;
  onBefore: (value: number) => void;
  onAfter: (value: number) => void;
  disabled?: boolean;
  /** Плашка и тост: только «до еды», без второго ряда. */
  beforeOnly?: boolean;
  beforeLegend?: string;
};

function Dots({
  name,
  value,
  onChange,
  disabled,
}: {
  name: string;
  value: number | null;
  onChange: (next: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="hunger-scale__row" role="radiogroup" aria-label={name}>
      {HUNGER_LEVELS.map((level) => (
        <button
          key={level.value}
          type="button"
          role="radio"
          aria-checked={value === level.value}
          aria-label={`${level.value}: ${level.label}`}
          className="hunger-scale__dot"
          disabled={disabled}
          onClick={() => onChange(level.value)}
        >
          {level.value}
        </button>
      ))}
    </div>
  );
}

/** Ряд из пяти точек. Можно не выбирать — сохранение это не держит. */
export function HungerScale({
  before,
  after,
  onBefore,
  onAfter,
  disabled = false,
  beforeOnly = false,
  beforeLegend = "До еды",
}: HungerScaleProps) {
  const beforeLabel = HUNGER_LEVELS.find((level) => level.value === before)?.label;
  const afterLabel = HUNGER_LEVELS.find((level) => level.value === after)?.label;

  return (
    <div className="hunger-scale" data-testid="hunger-scale">
      <p className="hunger-scale__legend">{beforeLegend}</p>
      <Dots name="Голод до еды" value={before} onChange={onBefore} disabled={disabled} />
      {beforeLabel ? <p className="hunger-scale__note">{beforeLabel}</p> : null}
      {beforeOnly ? null : (
        <details className="hunger-scale__fold">
          <summary>Как сейчас, после еды</summary>
          <Dots name="Голод после еды" value={after} onChange={onAfter} disabled={disabled} />
          {afterLabel ? <p className="hunger-scale__note">{afterLabel}</p> : null}
        </details>
      )}
    </div>
  );
}
