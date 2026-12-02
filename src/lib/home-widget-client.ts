/**
 * Мост к виджету Android. В обычном браузере методов нет — вызовы тихие.
 * На сайт calorievision.ru Capacitor не приезжает, поэтому зовём window.CvHomeWidget.
 */

import { getCalmSnapshot } from "@/components/use-calm-prefs";
import { resolveDayCalorieGoal } from "@/lib/day-card";
import { toDateKeyTz } from "@/lib/dates";
import { isHolidayBufferOn } from "@/lib/holiday-buffer";
import {
  buildHomeWidgetPayload,
  planWidgetWaterAbsorb,
  widgetOutfitId,
  type HomeWidgetPayload,
} from "@/lib/home-widget";
import { resolveMascotSkin } from "@/lib/mascot-skin";
import { readRationDayCache } from "@/lib/ration-day-cache";
import { resolveSituationOutfit } from "@/lib/situation-outfit";
import { readSituationClock } from "@/lib/situation-signals";
import { readCachedEquipped, readCachedOwned } from "@/lib/wardrobe-client";
import { enqueueWaterDraft, listWaterDrafts } from "@/lib/water-draft-queue";

type WidgetBridge = {
  update?: (json: string) => void;
  peekPendingWater?: () => string;
  clearPendingWater?: (idsJson: string) => void;
};

function bridge(): WidgetBridge | null {
  if (typeof window === "undefined") return null;
  const host = window as Window & { CvHomeWidget?: WidgetBridge };
  const native = host.CvHomeWidget;
  if (!native || typeof native.update !== "function") return null;
  return native;
}

function readTheme(): "light" | "dark" {
  try {
    const root = document.documentElement;
    if (root.classList.contains("theme-dark")) return "dark";
    const choice = root.getAttribute("data-theme");
    if (choice === "light") return "light";
    if (choice === "dark") return "dark";
    const stored = localStorage.getItem("cv-theme");
    if (stored === "dark") return "dark";
    if (stored === "light") return "light";
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function readHomeWidgetPayload(): HomeWidgetPayload | null {
  if (typeof window === "undefined") return null;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const today = toDateKeyTz(new Date(), zone);
  const day = readRationDayCache(today);
  const eaten = day?.meals.totalCalories ?? 0;
  const target = day
    ? resolveDayCalorieGoal({
        targetCalories: day.meals.target?.calories ?? null,
        training: day.meals.trainingDay ?? null,
        holiday: isHolidayBufferOn(today),
      })
    : null;
  const clock = readSituationClock();
  const equipped = readCachedEquipped();
  const situation =
    equipped === "auto"
      ? resolveSituationOutfit({
          hour: clock.hour,
          pathname: window.location.pathname,
          diaryEmpty: clock.diaryEmpty,
          workoutActive: clock.workoutActive,
          owned: readCachedOwned(),
        })
      : null;
  return buildHomeWidgetPayload({
    known: Boolean(day),
    hideNumbers: getCalmSnapshot().hideNumbers,
    eaten,
    target,
    waterMl: day?.water.totalMl ?? 0,
    waterTarget: day?.water.target ?? 0,
    outfitId: widgetOutfitId({
      equipped,
      situation,
      seasonal: resolveMascotSkin(new Date()),
    }),
    theme: readTheme(),
    timeZone: day?.account.timezone || zone,
  });
}

/** Обновить виджет из того, что уже лежит на клиенте. Без сети и без токена. */
export function notifyHomeWidget(): void {
  const native = bridge();
  if (!native?.update) return;
  const payload = readHomeWidgetPayload();
  if (!payload) return;
  // Без снимка дня не затираем прошлые цифры виджета.
  const body = payload.known
    ? payload
    : {
        theme: payload.theme,
        outfitId: payload.outfitId,
        timeZone: payload.timeZone,
        hideNumbers: payload.hideNumbers,
      };
  try {
    native.update(JSON.stringify(body));
  } catch {
    // мост старой сборки
  }
}

/**
 * Забрать черновики виджета в текущую очередь воды.
 * Уже лежащий clientRequestId второй раз не ставится.
 */
export function absorbWidgetWaterQueue(): number {
  const native = bridge();
  if (!native?.peekPendingWater) return 0;
  let raw = "[]";
  try {
    raw = native.peekPendingWater() || "[]";
  } catch {
    return 0;
  }
  let parsed: unknown = [];
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return 0;
  }
  const plan = planWidgetWaterAbsorb(listWaterDrafts(), parsed);
  for (const draft of plan.drafts) {
    enqueueWaterDraft(draft.selectedDate, draft.ml, draft.clientRequestId);
  }
  if (plan.acceptedIds.length && native.clearPendingWater) {
    try {
      native.clearPendingWater(JSON.stringify(plan.acceptedIds));
    } catch {
      // в следующий заход тот же ключ снова не задвоится
    }
  }
  return plan.drafts.length;
}
