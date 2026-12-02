"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Sheet } from "@/components/ds/ui";
import { WaterScale } from "@/components/WaterScale";
import { triggerHaptic } from "@/lib/haptics";
import { addedWaterMessage, announce, saveErrorMessage } from "@/lib/live-announce";
import { toDateKeyTz } from "@/lib/dates";
import { trackWaterLoggedGoal } from "@/lib/metrika-funnel";
import {
  notifyWaterLogged,
  OPEN_WATER_QUICK_EVENT,
  type OpenWaterQuickDetail,
} from "@/lib/open-water-quick";
import { withBasePath } from "@/lib/paths";
import { readRationDayCache } from "@/lib/ration-day-cache";
import { applyOptimisticWater, setOptimisticWaterTotal } from "@/lib/ration-day-cache-optimistic";
import { useTimezone } from "@/lib/use-timezone";
import { newClientRequestId } from "@/lib/meal-request-id";
import {
  enqueueWaterDraft,
  listWaterDrafts,
  removeWaterDraft,
  subscribeWaterDraftQueue,
  type WaterDraftItem,
} from "@/lib/water-draft-queue";
import { WATER_DAILY_TARGET_ML } from "@/lib/water-target";
import { formatWaterDelta, formatWaterLiters, formatWaterOf } from "@/lib/water-display";
import { showWaterUndo } from "@/components/WaterUndoHost";
import { useWaterPresets } from "@/components/useWaterPresets";
import { WATER_PRESET_MAX_ML, WATER_PRESET_MIN_ML } from "@/lib/water-presets";
import { requestOpenFoodText } from "@/lib/open-food-camera";
import { waterDrinkLabel, type WaterDrink } from "@/lib/water-drink";
import { WaterDrinkMark, WaterDrinkPicker } from "@/components/WaterDrinkPicker";
import { flushOutbox } from "@/lib/outbox/flush";

type WaterGlass = { id: string; ml: number; createdAt: string; drink?: string | null };

type WaterResponse = {
  totalMl: number;
  target: number;
  entries?: WaterGlass[];
  entry?: { id: string };
};

function glassTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
}

/**
 * Bottom sheet from center «+» → Вода. Logs today's ml without scrolling the ration.
 */
export function WaterQuickSheet() {
  const timezone = useTimezone();
  const { amounts, custom, savePresets, rememberUsed } = useWaterPresets();
  const [open, setOpen] = useState(false);
  const [totalMl, setTotalMl] = useState(0);
  const [target, setTarget] = useState(WATER_DAILY_TARGET_ML);
  const [entries, setEntries] = useState<WaterGlass[]>([]);
  const [drafts, setDrafts] = useState<WaterDraftItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftAmounts, setDraftAmounts] = useState<string[]>(["", "", ""]);
  const [editError, setEditError] = useState<string | null>(null);
  const [drink, setDrink] = useState<WaterDrink>("water");
  const [commitMl, setCommitMl] = useState<number | null>(null);

  const dateKey = toDateKeyTz(new Date(), timezone);

  useEffect(() => {
    setMounted(true);
  }, []);

  const load = useCallback(async () => {
    try {
      const resp = await fetch(withBasePath(`/api/water?date=${encodeURIComponent(dateKey)}`));
      if (!resp.ok) return;
      const data = (await resp.json()) as WaterResponse;
      setTotalMl(data.totalMl);
      setTarget(data.target);
      setEntries(Array.isArray(data.entries) ? data.entries : []);
    } catch {
      // non-critical
    }
  }, [dateKey]);

  useEffect(() => {
    function onOpen(event: Event) {
      const detail = (event as CustomEvent<OpenWaterQuickDetail>).detail;
      const cached = readRationDayCache(dateKey);
      if (cached?.water && cached.water.target > 0) {
        setTotalMl(cached.water.totalMl);
        setTarget(cached.water.target);
      }
      setOpen(true);
      setDoneMsg(null);
      setEditing(false);
      const ml = detail?.ml;
      if (detail?.commit && typeof ml === "number" && ml >= 1 && ml <= 5000) {
        setCommitMl(ml);
      }
      void load();
    }
    window.addEventListener(OPEN_WATER_QUICK_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_WATER_QUICK_EVENT, onOpen);
  }, [dateKey, load]);

  useEffect(() => {
    if (!open) return;
    const sync = () => setDrafts(listWaterDrafts().filter((item) => item.selectedDate === dateKey));
    sync();
    return subscribeWaterDraftQueue(sync);
  }, [open, dateKey]);

  const close = useCallback(() => setOpen(false), []);

  async function add(ml: number) {
    setLoading(true);
    setDoneMsg(null);
    const clientRequestId = newClientRequestId();
    const chosen = drink === "tea" || drink === "coffee" ? drink : null;
    if (chosen) {
      const draftId = enqueueWaterDraft(dateKey, ml, clientRequestId, chosen);
      setTotalMl((value) => value + ml);
      trackWaterLoggedGoal();
      notifyWaterLogged();
      rememberUsed(ml);
      setEntries((prev) => [
        ...prev,
        { id: draftId, ml, createdAt: new Date().toISOString(), drink: chosen },
      ]);
      try {
        await flushOutbox();
      } catch {
        // черновик остаётся в outbox
      }
      const queued = listWaterDrafts().some((item) => item.id === draftId);
      if (queued) {
        showWaterUndo({ ml, date: dateKey, draftId });
        setDoneMsg("Нет сети — напиток в очереди");
        announce(saveErrorMessage("Нет сети — напиток в очереди"));
      } else {
        await load();
        setDoneMsg(formatWaterDelta(ml));
        announce(addedWaterMessage(ml));
      }
      triggerHaptic();
      setLoading(false);
      return;
    }
    try {
      const resp = await fetch(withBasePath("/api/water"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: dateKey,
          ml,
          clientRequestId,
          ...(drink === "tea" || drink === "coffee" ? { drink } : {}),
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as WaterResponse;
        setTotalMl(data.totalMl);
        setTarget(data.target);
        setOptimisticWaterTotal(dateKey, data.totalMl, { target: data.target });
        trackWaterLoggedGoal();
        notifyWaterLogged();
        rememberUsed(ml);
        if (data.entry?.id) {
          showWaterUndo({ ml, date: dateKey, serverId: data.entry.id });
          setEntries((prev) => [
            ...prev,
            { id: data.entry!.id, ml, createdAt: new Date().toISOString(), drink: drink === "water" ? null : drink },
          ]);
        }
        setDoneMsg(formatWaterDelta(ml));
        announce(addedWaterMessage(ml));
        triggerHaptic();
        return;
      }
      const draftId = enqueueWaterDraft(dateKey, ml, clientRequestId, drink === "water" ? null : drink);
      setTotalMl((value) => value + ml);
      trackWaterLoggedGoal();
      notifyWaterLogged();
      rememberUsed(ml);
      showWaterUndo({ ml, date: dateKey, draftId });
      setDoneMsg("Нет сети — вода в офлайн-очереди");
      announce(saveErrorMessage("Нет сети — вода в офлайн-очереди"));
      triggerHaptic();
    } catch {
      const draftId = enqueueWaterDraft(dateKey, ml, clientRequestId, drink === "water" ? null : drink);
      setTotalMl((value) => value + ml);
      trackWaterLoggedGoal();
      notifyWaterLogged();
      rememberUsed(ml);
      showWaterUndo({ ml, date: dateKey, draftId });
      setDoneMsg("Нет сети — вода в офлайн-очереди");
      announce(saveErrorMessage("Нет сети — вода в офлайн-очереди"));
      triggerHaptic();
    } finally {
      setLoading(false);
    }
  }

  const addRef = useRef(add);
  addRef.current = add;

  useEffect(() => {
    if (commitMl == null) return;
    const ml = commitMl;
    setCommitMl(null);
    void addRef.current(ml);
  }, [commitMl]);

  async function removeServer(id: string) {
    const resp = await fetch(withBasePath("/api/water"), {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (!resp.ok) return;
    const data = (await resp.json()) as { totalMl?: number; target?: number };
    if (typeof data.totalMl === "number") {
      setTotalMl(data.totalMl);
      if (typeof data.target === "number") setTarget(data.target);
      setOptimisticWaterTotal(dateKey, data.totalMl, { target: data.target });
    }
    setEntries((prev) => prev.filter((entry) => entry.id !== id));
    notifyWaterLogged();
  }

  function removeDraft(item: WaterDraftItem) {
    removeWaterDraft(item.id);
    applyOptimisticWater(item.selectedDate, -item.ml);
    setTotalMl((value) => Math.max(0, value - item.ml));
    notifyWaterLogged();
  }

  function openEditor() {
    const seed = custom.length > 0 ? custom : [];
    setDraftAmounts([0, 1, 2].map((index) => (seed[index] != null ? String(seed[index]) : "")));
    setEditError(null);
    setEditing(true);
  }

  async function saveEditor() {
    const filled = draftAmounts.map((value) => value.trim()).filter(Boolean).map((value) => Number(value));
    const result = await savePresets(filled);
    if (!result.ok) {
      setEditError(result.error);
      return;
    }
    setEditing(false);
    setEditError(null);
  }

  if (!mounted) return null;

  const pct = Math.min(100, Math.round((totalMl / Math.max(1, target)) * 100));
  const done = pct >= 100;
  const remaining = Math.max(0, target - totalMl);
  const glasses = [...entries].reverse();

  return (
    <Sheet
      open={open}
      onClose={close}
      title="Вода сегодня"
      hint="Быстрая запись из «+»"
      aboveTabs
      centerOnWide
      zIndex={80}
    >
      <div className="flex flex-col gap-3">
          <div className="rounded-2xl border border-[var(--border-quiet)] bg-[var(--accent-water-soft)] px-4 py-3">
            <p className="text-sm font-semibold text-[var(--accent-ink)]">
              {formatWaterOf(totalMl, target)}
              <span className="ml-2 text-xs font-bold tabular-nums text-[var(--accent-ink)]">
                {done ? "✓ норма" : `${pct}%`}
              </span>
            </p>
            <p className="mt-0.5 text-xs text-[var(--muted-strong)]">
              {done ? "Норма выполнена" : remaining > 0 ? `Осталось ${formatWaterLiters(remaining)} л` : "Быстрые кнопки"}
            </p>
            <WaterScale totalMl={totalMl} targetMl={target} />
          </div>

          <WaterDrinkPicker value={drink} onChange={setDrink} />

          <div className="grid grid-cols-2 gap-2">
            {amounts.map((ml) => (
              <button
                key={ml}
                type="button"
                className="min-h-11 rounded-2xl border border-[var(--border-quiet)] bg-[var(--surface-mist)]/80 text-base font-semibold tabular-nums text-[var(--accent-ink)] hover:border-[var(--accent-water)]/45 hover:bg-[var(--accent-water-soft)] disabled:opacity-50"
                disabled={loading}
                onClick={() => void add(ml)}
              >
                {formatWaterDelta(ml)}
              </button>
            ))}
          </div>

          {editing ? (
            <div className="flex flex-col gap-2">
              <p className="text-xs text-[var(--muted)]">До трёх объёмов, от {WATER_PRESET_MIN_ML} до {WATER_PRESET_MAX_ML} мл</p>
              {draftAmounts.map((value, index) => (
                <input
                  key={index}
                  inputMode="numeric"
                  className="ds-field min-h-11 text-base tabular-nums"
                  placeholder={index === 0 ? "Например 600" : "Пусто"}
                  value={value}
                  onChange={(event) => {
                    const next = [...draftAmounts];
                    next[index] = event.target.value;
                    setDraftAmounts(next);
                  }}
                  aria-label={`Объём ${index + 1}`}
                />
              ))}
              {editError ? <p className="text-sm text-[var(--danger-ink)]">{editError}</p> : null}
              <div className="flex gap-2">
                <button type="button" className="ds-btn ds-btn--primary min-h-11 flex-1" onClick={() => void saveEditor()}>
                  Сохранить
                </button>
                <button
                  type="button"
                  className="ds-btn ds-btn--secondary min-h-11"
                  onClick={() => {
                    void savePresets([]).then(() => setEditing(false));
                  }}
                >
                  Как было
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="min-h-11 text-left text-sm font-semibold text-[var(--accent-ink)]" onClick={openEditor}>
              Изменить кнопки
            </button>
          )}

          <button
            type="button"
            className="min-h-11 text-left text-sm font-semibold text-[var(--accent-ink)]"
            onClick={() => {
              close();
              requestOpenFoodText();
            }}
          >
            Это с калориями
          </button>

          {doneMsg ? <p className="text-sm text-[var(--accent-ink)]">{doneMsg}</p> : null}

          {glasses.length > 0 || drafts.length > 0 ? (
            <ul className="flex flex-col gap-1">
              {drafts.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-2 rounded-xl px-1">
                  <span className="inline-flex min-w-0 items-center gap-2 text-sm tabular-nums text-[var(--muted-strong)]">
                    <WaterDrinkMark drink={item.drink} />
                    В очереди · {waterDrinkLabel(item.drink)} · {item.ml} мл
                  </span>
                  <button type="button" className="min-h-11 min-w-11 text-sm font-semibold text-[var(--accent-ink)]" onClick={() => removeDraft(item)}>
                    Удалить
                  </button>
                </li>
              ))}
              {glasses.map((entry) => (
                <li key={entry.id} className="flex items-center justify-between gap-2 rounded-xl px-1">
                  <span className="inline-flex min-w-0 items-center gap-2 text-sm tabular-nums text-[var(--foreground)]">
                    <WaterDrinkMark drink={entry.drink} />
                    {glassTime(entry.createdAt)} · {waterDrinkLabel(entry.drink)} · {entry.ml} мл
                  </span>
                  <button type="button" className="min-h-11 min-w-11 text-sm font-semibold text-[var(--accent-ink)]" onClick={() => void removeServer(entry.id)}>
                    Удалить
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-[var(--muted)]">Стаканов за сегодня пока нет</p>
          )}
      </div>
    </Sheet>
  );
}
