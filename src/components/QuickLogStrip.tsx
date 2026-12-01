"use client";

import { useCallback, useEffect, useState } from "react";
import { isLikelyOfflineError, shouldQueueMealSave } from "@/lib/connectivity";
import { enqueueFailedSave } from "@/lib/meal-draft-queue";
import { copyYesterdayEntriesFromCache } from "@/lib/copy-yesterday-from-cache";
import { trackFirstMealSaveGoal, trackMealSavedGoal } from "@/lib/metrika-funnel";
import { withBasePath } from "@/lib/paths";
import { buildQuickMealLogExtras } from "@/lib/quick-meal-log";
import { useTimezone } from "@/lib/use-timezone";
import type { SaveMealInput } from "@/lib/save-meal";
import { clientRequestIdForAttempt, finishClientRequestAttempt } from "@/lib/meal-request-id";
import { NEWBIE_FOODS, emptyDayMode } from "@/lib/empty-day";
import { requestOpenFoodText } from "@/lib/open-food-camera";
import { markStarterSignal } from "@/lib/starter-quests";
import { useOptionalRationDay } from "@/components/RationDayProvider";
import { MyFoodSheet } from "@/components/MyFoodSheet";
import { useUndoAction } from "@/lib/undo-action";
import { removeMealDraft } from "@/lib/meal-draft-queue";
import { announce } from "@/lib/live-announce";

const QUICK_ADD_CACHE_KEY = "cv-quick-add-cache-v1";
const FAVORITES_CACHE_KEY = "cv-favorites-cache-v1";

type QuickAddResponse = {
  yesterdayDate: string;
  yesterdayCount: number;
};

type FavoriteFood = {
  id: string;
  name: string;
  calories: number;
  protein: number | null;
  fat: number | null;
  carbs: number | null;
  fiber: number | null;
  sugar: number | null;
  portionGrams: number | null;
  useCount: number;
};

type QuickLogStripProps = {
  selectedDate: string;
  refreshKey: number;
  /** Hide when diary is empty — empty DailyLog already offers copy-yesterday. */
  mealCount: number;
  onSaved: () => void;
};

function readQuickAddCache(): QuickAddResponse | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(QUICK_ADD_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as QuickAddResponse;
    if (!parsed || typeof parsed.yesterdayCount !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

function readFavoritesCache(): FavoriteFood[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(FAVORITES_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is FavoriteFood =>
        item != null &&
        typeof item === "object" &&
        typeof (item as FavoriteFood).id === "string" &&
        typeof (item as FavoriteFood).name === "string" &&
        typeof (item as FavoriteFood).calories === "number",
    );
  } catch {
    return [];
  }
}

/**
 * Day-surface strip: «Как вчера» + top favorites above the meal feed.
 * Full QuickAddAgain accordion stays below for templates / more.
 * Shows even when today is empty so the first action is one tap.
 */
export function QuickLogStrip({
  selectedDate,
  refreshKey,
  mealCount: _mealCount,
  onSaved,
}: QuickLogStripProps) {
  const timezone = useTimezone();
  const day = useOptionalRationDay();
  const [yesterdayDate, setYesterdayDate] = useState<string | null>(null);
  const [yesterdayCount, setYesterdayCount] = useState(0);
  const [favorites, setFavorites] = useState<FavoriteFood[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mineOpen, setMineOpen] = useState(false);
  const copyUndo = useUndoAction<{ ids: string[]; queueIds: string[] }>();

  const load = useCallback(async () => {
    const cachedQa = readQuickAddCache();
    if (cachedQa) {
      setYesterdayDate(cachedQa.yesterdayDate);
      setYesterdayCount(cachedQa.yesterdayCount);
    }
    const cachedFav = readFavoritesCache();
    if (cachedFav.length > 0) setFavorites(cachedFav.slice(0, 2));

    try {
      const [qaResp, favResp] = await Promise.all([
        fetch(withBasePath("/api/meals/quick-add")),
        fetch(withBasePath("/api/custom-foods")),
      ]);
      if (qaResp.ok) {
        const qa = (await qaResp.json()) as QuickAddResponse;
        setYesterdayDate(qa.yesterdayDate);
        setYesterdayCount(qa.yesterdayCount);
      }
      if (favResp.ok) {
        const fav = (await favResp.json()) as { foods?: FavoriteFood[] };
        const list = Array.isArray(fav.foods) ? fav.foods : [];
        const sorted = [...list].sort((a, b) => (b.useCount ?? 0) - (a.useCount ?? 0));
        setFavorites(sorted.slice(0, 2));
      }
    } catch {
      // keep cache
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  async function copyYesterday() {
    if (!yesterdayDate || yesterdayCount <= 0) return;
    setBusy("yesterday");
    setNotice(null);
    try {
      const resp = await fetch(withBasePath("/api/meals/copy"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fromDate: yesterdayDate, toDate: selectedDate }),
      });
      const payload = (await resp.json()) as { error?: string; ids?: string[] };
      if (resp.ok) {
        markStarterSignal("repeat_yesterday");
        trackFirstMealSaveGoal();
        trackMealSavedGoal();
        const ids = Array.isArray(payload.ids) ? payload.ids.filter((id) => typeof id === "string") : [];
        if (ids.length > 0) {
          copyUndo.push({ label: "Повторили вчера", payload: { ids, queueIds: [] } });
        }
        onSaved();
      } else {
        setNotice(payload.error ?? "Не удалось скопировать");
      }
    } catch (err) {
      if (isLikelyOfflineError(err)) {
        const entries = copyYesterdayEntriesFromCache(selectedDate);
        if (entries.length === 0) {
          setNotice("Вчерашний день не найден в кэше на устройстве");
        } else {
          const queueIds: string[] = [];
          for (let i = 0; i < entries.length; i += 20) {
            queueIds.push(enqueueFailedSave(selectedDate, { entries: entries.slice(i, i + 20) }));
          }
          copyUndo.push({
            label: "Повторили вчера",
            payload: { ids: [], queueIds: queueIds.filter(Boolean) },
            offlineQueueIds: queueIds.filter(Boolean),
          });
          setNotice("Скопировано в очередь на устройстве — отправим при связи");
          onSaved();
        }
      } else {
        setNotice("Нет сети — копирование недоступно офлайн");
      }
    } finally {
      setBusy(null);
    }
  }

  async function logFavorite(food: FavoriteFood) {
    setBusy(food.id);
    setNotice(null);
    const { mealType, eatenAt } = buildQuickMealLogExtras(selectedDate, timezone);
    const attempt = `quick-log:${selectedDate}:${food.id}`;
    const body: SaveMealInput = {
      date: selectedDate,
      dishName: food.name,
      calories: food.calories,
      protein: food.protein ?? undefined,
      fat: food.fat ?? undefined,
      carbs: food.carbs ?? undefined,
      fiber: food.fiber ?? undefined,
      sugar: food.sugar ?? undefined,
      portionGrams: food.portionGrams ?? undefined,
      mealType,
      eatenAt,
      clientRequestId: clientRequestIdForAttempt(attempt),
    };
    try {
      const resp = await fetch(withBasePath("/api/meals"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (resp.ok) {
        finishClientRequestAttempt(attempt);
        void fetch(withBasePath(`/api/custom-foods/${food.id}/use`), { method: "POST" });
        trackFirstMealSaveGoal();
        trackMealSavedGoal();
        onSaved();
        return;
      }
      if (shouldQueueMealSave(resp.status, null)) {
        enqueueFailedSave(selectedDate, body);
        setNotice("Не записалось — в очереди");
        onSaved();
      }
    } catch (err) {
      if (shouldQueueMealSave(null, err)) {
        enqueueFailedSave(selectedDate, body);
        setNotice("В очереди на устройстве");
        onSaved();
      }
    } finally {
      setBusy(null);
    }
  }

  const mode = emptyDayMode({
    totalMealEntries: day?.data?.streak?.daysLoggedTotal ?? (yesterdayCount > 0 ? 1 : null),
    yesterdayHasMeals: yesterdayCount > 0,
  });
  const showYesterday = mode === "copy-yesterday" && Boolean(yesterdayDate);
  const topFavs = favorites.slice(0, 2);

  async function undoCopy() {
    const ticket = copyUndo.undo();
    if (!ticket) return;
    announce("Отменено");
    if (ticket.offlineQueueIds.length > 0) {
      for (const id of ticket.offlineQueueIds) removeMealDraft(id);
      onSaved();
      return;
    }
    await Promise.all(
      ticket.payload.ids.map((id) => fetch(withBasePath(`/api/meals/${id}`), { method: "DELETE" })),
    );
    onSaved();
  }

  return (
    <div className="quick-log-strip" aria-label="Быстрый лог">
      {copyUndo.ticket ? (
        <div className="undo-toast mb-2 flex min-h-11 items-center justify-between gap-2 rounded-2xl bg-[var(--accent-ink)] px-3 py-2 text-sm text-white">
          <span>{copyUndo.ticket.label}</span>
          <button type="button" className="min-h-11 rounded-lg bg-white/20 px-3 text-xs font-semibold" onClick={() => void undoCopy()}>
            Отменить
          </button>
        </div>
      ) : null}
      <div className="quick-log-strip__head">
        <h2 className="ds-title">Быстро записать</h2>
        <button type="button" className="quick-log-strip__all" onClick={() => setMineOpen(true)}>
          Все
        </button>
        {notice ? <p className="quick-log-strip__notice">{notice}</p> : null}
      </div>
      <div className="quick-log-strip__chips">
        {showYesterday ? (
          <button
            type="button"
            className="chip quick-log-strip__chip"
            disabled={busy !== null}
            onClick={() => void copyYesterday()}
          >
            <RepeatIcon />
            <span className="quick-log-strip__name">
              {busy === "yesterday" ? "Копируем…" : `Как вчера · ${yesterdayCount}`}
            </span>
          </button>
        ) : null}
        {mode === "newbie"
          ? NEWBIE_FOODS.map((food) => (
              <button
                key={food.name}
                type="button"
                className="chip quick-log-strip__chip"
                onClick={() => requestOpenFoodText(food.query)}
              >
                <PlateIcon />
                <span className="quick-log-strip__name">{food.name}</span>
              </button>
            ))
          : null}
        {topFavs.map((food) => (
          <button
            key={food.id}
            type="button"
            className="chip quick-log-strip__chip"
            disabled={busy !== null}
            title={`${food.name} · ${food.calories} ккал`}
            onClick={() => void logFavorite(food)}
          >
            {busy === food.id ? (
              "…"
            ) : (
              <>
                <PlateIcon />
                <span className="quick-log-strip__name">{food.name}</span>
                <span className="quick-log-strip__kcal">{food.calories}</span>
              </>
            )}
          </button>
        ))}
      </div>
      <MyFoodSheet
        open={mineOpen}
        selectedDate={selectedDate}
        refreshKey={refreshKey}
        onClose={() => setMineOpen(false)}
        onSaved={() => {
          onSaved();
        }}
      />
    </div>
  );
}

function PlateIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function RepeatIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M17 3l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M3 11V9a4 4 0 0 1 4-4h14" strokeLinecap="round" />
      <path d="M7 21l-4-4 4-4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M21 13v2a4 4 0 0 1-4 4H3" strokeLinecap="round" />
    </svg>
  );
}
