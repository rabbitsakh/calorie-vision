"use client";

import { waterDrinkLabel, type WaterDrink } from "@/lib/water-drink";

export function WaterDrinkMark({ drink }: { drink?: string | null }) {
  const kind = drink === "tea" || drink === "coffee" ? drink : "water";
  return (
    <svg className={`water-drink-mark water-drink-mark--${kind}`} viewBox="0 0 24 24" aria-hidden="true">
      {kind === "water" ? (
        <path d="M12 3s6 6.2 6 10.2A6 6 0 0 1 6 13.2C6 9.2 12 3 12 3z" />
      ) : (
        <>
          <path d="M6 9h12l-1.2 8.2A3 3 0 0 1 13.8 20h-3.6a3 3 0 0 1-3-2.8L6 9z" />
          <path d="M8 6.5c.6-1.2 1.2-1.2 1.8 0 .6 1.2 1.2 1.2 1.8 0" />
          {kind === "coffee" ? <path d="M16 11h2.2a2 2 0 0 1 0 4H16" /> : null}
        </>
      )}
    </svg>
  );
}

export function WaterDrinkPicker({
  value,
  onChange,
}: {
  value: WaterDrink;
  onChange: (next: WaterDrink) => void;
}) {
  const options: WaterDrink[] = ["water", "tea", "coffee"];
  return (
    <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Напиток">
      {options.map((drink) => {
        const on = value === drink;
        return (
          <button
            key={drink}
            type="button"
            role="radio"
            aria-checked={on}
            className={`water-drink${on ? " is-on" : ""}`}
            onClick={() => onChange(drink)}
          >
            <WaterDrinkMark drink={drink} />
            <span>{waterDrinkLabel(drink)}</span>
          </button>
        );
      })}
    </div>
  );
}
