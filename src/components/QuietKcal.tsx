"use client";

import { useState } from "react";
import { energyAria, energyBand, formatEnergyKcal } from "@/lib/energy-display";
import { useCalmPrefs } from "@/components/use-calm-prefs";
import "@/styles/calm-rhythm.css";

type QuietKcalProps = {
  kcal: number;
  /** Цель дня. Без неё на обзоре пишем «записи есть», не «норма». */
  target?: number | null;
  /** meal — кнопка «ккал» на карточке приёма. day — слово мало / норма / много. */
  mode?: "day" | "meal";
  className?: string;
  /** Текст, когда числа видны. Иначе «1 240 ккал». */
  visible?: string;
};

/**
 * Крупные ккал. В режиме «без цифр» слово или кнопка, число — по тапу.
 * Точная цифра всегда в aria.
 */
export function QuietKcal({ kcal, target = null, mode = "day", className = "", visible }: QuietKcalProps) {
  const { hideNumbers } = useCalmPrefs();
  const [open, setOpen] = useState(false);
  const exact = visible ?? `${formatEnergyKcal(kcal)} ккал`;
  if (!hideNumbers || open) {
    return <span className={className}>{exact}</span>;
  }
  const band = energyBand({ eaten: kcal, target });
  const label = mode === "meal" ? "ккал" : band.word;
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl px-2 font-bold text-[var(--foreground)] ${className}`}
      aria-label={energyAria(kcal, mode === "meal" ? "калории" : band.word)}
      data-energy-word={mode === "day" ? band.word : "meal"}
      data-tone={band.tone}
      onClick={() => setOpen(true)}
    >
      <span className="quiet-energy-dot" data-tone={band.tone} aria-hidden />
      {label}
    </button>
  );
}
