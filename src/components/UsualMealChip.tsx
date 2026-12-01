"use client";

import { usualMealChipText, type UsualMealSuggestion } from "@/lib/usual-meal";
import "@/styles/ideas-plate.css";

type UsualMealChipProps = {
  suggestion: UsualMealSuggestion;
  disabled?: boolean;
  busy?: boolean;
  onRepeat: () => void;
};

/** Один тап повторяет привычное блюдо. Пустой подсказки снаружи нет. */
export function UsualMealChip({ suggestion, disabled = false, busy = false, onRepeat }: UsualMealChipProps) {
  return (
    <button
      type="button"
      className="usual-meal-chip"
      data-testid="usual-meal-chip"
      disabled={disabled || busy}
      onClick={onRepeat}
    >
      {busy ? "Записываю…" : usualMealChipText(suggestion)}
    </button>
  );
}
