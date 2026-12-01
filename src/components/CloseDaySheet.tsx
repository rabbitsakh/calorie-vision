"use client";

import { useEffect, useState } from "react";
import { DiaryNoteWidget } from "@/components/DiaryNoteWidget";
import { EveningCheckin } from "@/components/EveningCheckin";
import { EveningDaySummaryCard } from "@/components/EveningDaySummaryCard";
import { useOptionalRationDay } from "@/components/RationDayProvider";
import { Sheet } from "@/components/ds/ui";
import { formatWaterOf } from "@/lib/water-display";

export const OPEN_CLOSE_DAY_EVENT = "cv-open-close-day";

type CloseDaySheetProps = {
  open: boolean;
  onClose: () => void;
  today: string;
  selectedDate: string;
  timezone?: string | null;
  onSaved?: () => void;
};

/** Вечерний ритуал: итог, настроение, заметка и напоминание про листок. */
export function CloseDaySheet({
  open,
  onClose,
  today,
  selectedDate,
  timezone,
  onSaved,
}: CloseDaySheetProps) {
  const day = useOptionalRationDay();
  const meals = day?.data?.meals;
  const water = day?.data?.water;
  const kcal = meals?.totalCalories ?? 0;
  const protein = meals?.totalProtein ?? 0;
  const waterLine =
    water && water.target > 0 ? formatWaterOf(water.totalMl, water.target) : "—";

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Закрыть день"
      testId="close-day-sheet"
      aboveTabs
    >
      <div className="flex flex-col gap-4 pb-4">
        <p className="text-base font-semibold tabular-nums text-[var(--foreground)]" data-testid="close-day-summary">
          {kcal} ккал · белок {Math.round(protein)} г · вода {waterLine}
        </p>
        <EveningCheckin today={today} selectedDate={selectedDate} timezone={timezone} embedded />
        {selectedDate === today ? (
          <EveningDaySummaryCard
            today={today}
            selectedDate={selectedDate}
            timezone={timezone}
            onSaved={onSaved ?? (() => {})}
          />
        ) : null}
        <DiaryNoteWidget selectedDate={selectedDate} />
        <p className="text-sm text-[var(--muted-strong)]">
          Листок дня и сундук остаются на экране «Сегодня» — ритуал их не пересчитывает.
        </p>
        <button type="button" className="btn btn-primary min-h-11" onClick={onClose}>
          Готово
        </button>
      </div>
    </Sheet>
  );
}

export function useCloseDaySheet(enabled: boolean) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const openSheet = () => setOpen(true);
    window.addEventListener(OPEN_CLOSE_DAY_EVENT, openSheet);
    const params = new URLSearchParams(window.location.search);
    if (params.get("closeDay") === "1" || window.location.hash === "#close-day") {
      setOpen(true);
    }
    return () => window.removeEventListener(OPEN_CLOSE_DAY_EVENT, openSheet);
  }, [enabled]);

  return { open, setOpen };
}
