"use client";

import { useCallback, useEffect, useState } from "react";
import { formatPendingConfirmHint } from "@/lib/confirm-review-cta";
import {
  clearPendingConfirmDraft,
  getPendingConfirmDraft,
  subscribeMealDraftQueue,
  type PendingConfirmDraft,
} from "@/lib/meal-draft-queue";
import { requestOpenPendingConfirm } from "@/lib/open-food-camera";
import { useBannerSlot } from "@/components/BannerPriority";

function draftDishName(draft: PendingConfirmDraft): string | null {
  const fromUi = draft.ui?.dishes?.[0]?.dishName?.trim();
  if (fromUi) return fromUi;
  const recognition = draft.result.recognition;
  const fromItems = recognition.items?.[0]?.dishName?.trim();
  if (fromItems) return fromItems;
  const fromDish = recognition.dishName?.trim();
  return fromDish || null;
}

function draftCalories(draft: PendingConfirmDraft): number | null {
  const uiDishes = draft.ui?.dishes;
  if (uiDishes && uiDishes.length > 0) {
    const sum = uiDishes.reduce((acc, d) => acc + (Number(d.calories) || 0), 0);
    if (sum > 0) return sum;
  }
  const recognition = draft.result.recognition;
  if (recognition.items && recognition.items.length > 0) {
    const sum = recognition.items.reduce((acc, item) => acc + (Number(item.calories) || 0), 0);
    if (sum > 0) return sum;
  }
  const cal = Number(recognition.calories);
  return Number.isFinite(cal) && cal > 0 ? cal : null;
}

function draftMultiCount(draft: PendingConfirmDraft): number {
  const uiCount = draft.ui?.dishes?.length ?? 0;
  if (uiCount > 1) return uiCount;
  const items = draft.result.recognition.items?.length ?? 0;
  return items > 1 ? items : 1;
}

/** Soft resume CTA when a confirm draft sits on device (1.11.0 — no auto-hijack). */
export function PendingConfirmBanner({
  selectedDate,
  compact = false,
}: {
  selectedDate: string;
  /** Single-line ops strip for ration first viewport. */
  compact?: boolean;
}) {
  const [draft, setDraft] = useState<PendingConfirmDraft | null>(null);

  const refresh = useCallback(() => {
    setDraft(getPendingConfirmDraft(selectedDate));
  }, [selectedDate]);

  useEffect(() => {
    refresh();
    return subscribeMealDraftQueue(refresh);
  }, [refresh]);

  const shown = useBannerSlot("pending-confirm", Boolean(draft?.result));
  if (!shown || !draft?.result) return null;

  const dishName = draftDishName(draft);
  const calories = draftCalories(draft);
  const multiCount = draftMultiCount(draft);
  const hint = formatPendingConfirmHint({
    dishName,
    calories,
    photoKind: draft.result.recognition.photoKind,
    multiCount,
  });

  if (compact) {
    return (
      <div className="ration-day-ops-row" role="status">
        <div className="ration-day-ops-chip ration-day-ops-chip--accent flex items-center gap-2 text-sm">
          <button
            type="button"
            className="min-w-0 flex-1 truncate text-left font-semibold text-[var(--accent-ink)]"
            onClick={() => requestOpenPendingConfirm()}
            title={hint}
          >
            Проверка · {dishName || "фото"}
          </button>
          <button
            type="button"
            className="confirm-family-cta shrink-0 !min-h-0 !px-3 !py-1.5"
            onClick={() => requestOpenPendingConfirm()}
          >
            Дальше
          </button>
          <button
            type="button"
            className="offline-chrome-link shrink-0"
            onClick={() => clearPendingConfirmDraft(selectedDate)}
          >
            Сброс
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="confirm-family text-sm text-[var(--ink)]" role="status">
      <p className="confirm-family-skim">Незавершённая проверка</p>
      <p className="text-xs text-[var(--muted-strong)]">{hint}</p>
      <div className="confirm-family-actions flex flex-wrap gap-1.5 !border-t-0 !pt-1.5">
        <button
          type="button"
          className="confirm-family-cta"
          onClick={() => requestOpenPendingConfirm()}
        >
          Продолжить
        </button>
        <button
          type="button"
          className="confirm-family-secondary"
          onClick={() => clearPendingConfirmDraft(selectedDate)}
        >
          Удалить
        </button>
      </div>
    </div>
  );
}
