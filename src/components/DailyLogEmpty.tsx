"use client";

import { Mascot } from "@/components/Mascot";
import { MASCOT_COPY } from "@/lib/mascot-copy";
import { NEWBIE_FOODS, type EmptyDayMode } from "@/lib/empty-day";

type DailyLogEmptyProps = {
  sceneFeed?: boolean;
  mealFilter?: string;
  onAddFood?: (mealType?: string) => void;
  onAddFoodText?: () => void;
  yesterdayHasMeals: boolean;
  yesterdayHasBreakfast: boolean;
  showCopyOptions: boolean;
  onToggleCopyOptions: () => void;
  copying: boolean;
  copyError: string | null;
  onCopyYesterdayBreakfast: () => void;
  onCopyYesterday: () => void;
  emptyMode?: EmptyDayMode;
  onNewbieFood?: (query: string) => void;
};

/** Wave 4: theatrical empty day — primary «+», optional text, tertiary copy-yesterday. */
export function DailyLogEmpty({
  sceneFeed = false,
  mealFilter = "ALL",
  onAddFood,
  onAddFoodText,
  yesterdayHasMeals,
  yesterdayHasBreakfast,
  showCopyOptions,
  onToggleCopyOptions,
  copying,
  copyError,
  onCopyYesterdayBreakfast,
  onCopyYesterday,
  emptyMode = "copy-yesterday",
  onNewbieFood,
}: DailyLogEmptyProps) {
  const showCopy = emptyMode === "copy-yesterday" && (yesterdayHasMeals || yesterdayHasBreakfast);
  const newbie = emptyMode === "newbie";
  return (
    <div
      className={`ration-empty-day flex flex-col items-center gap-5 px-6 py-14 text-center ${
        sceneFeed ? "" : "rounded-2xl border border-dashed border-[var(--border-quiet)] text-[var(--muted)]"
      }`}
    >
      <Mascot pose="empty" size="lg" title={MASCOT_COPY.emptyDiary.title} entrance />
      <p className="font-display text-[1.55rem] font-semibold tracking-tight text-[var(--foreground)] sm:text-[1.75rem]">
        {MASCOT_COPY.emptyDiary.headline}
      </p>
      <p className="max-w-sm text-base leading-relaxed text-[var(--muted-strong)]">
        {MASCOT_COPY.emptyDiary.body}
      </p>
      {newbie ? (
        <p className="max-w-sm text-base font-semibold text-[var(--foreground)]">
          Сфотографируй любую тарелку
        </p>
      ) : null}
      {onAddFood ? (
        <button
          type="button"
          className="btn btn-primary mt-2 min-h-12 px-8 text-base"
          onClick={() => onAddFood(mealFilter !== "ALL" ? mealFilter : undefined)}
        >
          {newbie ? "Сфотографировать" : "Добавить через «+»"}
        </button>
      ) : null}
      {newbie && onNewbieFood ? (
        <div className="flex flex-wrap justify-center gap-2">
          {NEWBIE_FOODS.map((food) => (
            <button
              key={food.name}
              type="button"
              className="min-h-11 rounded-full bg-[var(--accent-soft)] px-4 text-base font-semibold text-[var(--accent-ink)]"
              onClick={() => onNewbieFood(food.query)}
            >
              {food.name}
            </button>
          ))}
        </div>
      ) : null}
      {onAddFoodText ? (
        <button
          type="button"
          className="text-sm font-semibold text-[var(--accent-ink)] underline-offset-2 hover:underline"
          onClick={onAddFoodText}
        >
          Текстом
        </button>
      ) : null}
      {showCopy ? (
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            className="text-sm font-semibold text-[var(--muted)] underline-offset-2 hover:text-[var(--accent-ink)] hover:underline"
            onClick={onToggleCopyOptions}
            aria-expanded={showCopyOptions}
          >
            {showCopyOptions ? "Скрыть" : "Скопировать вчера"}
          </button>
          {showCopyOptions ? (
            <div className="flex flex-col items-center gap-2">
              {yesterdayHasBreakfast ? (
                <button
                  type="button"
                  className="btn btn-secondary text-sm"
                  disabled={copying}
                  onClick={onCopyYesterdayBreakfast}
                >
                  {copying ? "Копируем..." : "Только вчерашний завтрак"}
                </button>
              ) : null}
              {yesterdayHasMeals ? (
                <button
                  type="button"
                  className="btn btn-secondary text-sm"
                  disabled={copying}
                  onClick={onCopyYesterday}
                >
                  {copying ? "Копируем..." : "Весь вчерашний день"}
                </button>
              ) : null}
              {copyError ? (
                <p className="max-w-xs text-sm text-red-600" role="alert">
                  {copyError}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
