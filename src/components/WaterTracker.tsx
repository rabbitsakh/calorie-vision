"use client";

import { useCallback, useEffect, useState } from "react";
import { useOptionalRationDay } from "@/components/RationDayProvider";
import { shownWaterMl, shownWaterTargetMl } from "@/lib/day-facts";
import { trackWaterLoggedGoal } from "@/lib/metrika-funnel";
import { notifyWaterLogged, WATER_LOGGED_EVENT } from "@/lib/open-water-quick";
import { withBasePath } from "@/lib/paths";
import { setOptimisticWaterTotal } from "@/lib/ration-day-cache-optimistic";
import { enqueueWaterDraft } from "@/lib/water-draft-queue";
import { newClientRequestId } from "@/lib/meal-request-id";
import { showWaterUndo } from "@/components/WaterUndoHost";
import { useWaterPresets } from "@/components/useWaterPresets";
import { hidePanelToday, isPanelHiddenToday, showPanelToday } from "@/lib/panel-visibility";
import { WaterScale } from "@/components/WaterScale";
import { WATER_DAILY_TARGET_ML } from "@/lib/water-target";
import { waterFillRatio } from "@/lib/home-screen";
import { formatWaterDelta, formatWaterLiters, formatWaterOf } from "@/lib/water-display";

type WaterResponse = {
  totalMl: number;
  target: number;
};

const PANEL_ID = "water";
const TIP_KEY = "water-onboarding-tip";

function hasSeenWaterTip(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return localStorage.getItem(TIP_KEY) === "1";
  } catch {
    return true;
  }
}

function markWaterTipSeen(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(TIP_KEY, "1");
  } catch {
    // ignore
  }
}

export function WaterTracker({
  selectedDate,
  onChanged,
  compact = false,
  preview = null,
}: {
  selectedDate: string;
  onChanged?: () => void;
  /** Dense strip for the top of the ration page (quick +ml chips). */
  compact?: boolean;
  /** Превью без сети: стартовые числа, запросы не ходят. */
  preview?: { totalMl: number; target: number } | null;
}) {
  const day = useOptionalRationDay();
  const { amounts, rememberUsed } = useWaterPresets();
  const [totalMl, setTotalMl] = useState(preview?.totalMl ?? 0);
  const [target, setTarget] = useState(preview?.target ?? WATER_DAILY_TARGET_ML);
  const [loading, setLoading] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [showTip, setShowTip] = useState(false);

  useEffect(() => {
    setHidden(isPanelHiddenToday(PANEL_ID, selectedDate));
    setShowTip(!hasSeenWaterTip());
  }, [selectedDate]);

  const load = useCallback(async () => {
    try {
      const resp = await fetch(withBasePath(`/api/water?date=${selectedDate}`));
      if (!resp.ok) return;
      const data = (await resp.json()) as WaterResponse;
      setTotalMl(data.totalMl);
      setTarget(data.target);
    } catch {
      // non-critical
    }
  }, [selectedDate]);

  useEffect(() => {
    if (hidden || preview) return;

    if (day?.data?.date === selectedDate && day.data.water) {
      setTotalMl(shownWaterMl(day.data.water.totalMl));
      setTarget(shownWaterTargetMl(day.data.water.target) || WATER_DAILY_TARGET_ML);
      return;
    }

    if (day && day.date === selectedDate) {
      return;
    }

    void load();
  }, [load, hidden, day, selectedDate, preview]);

  useEffect(() => {
    function onLogged() {
      if (preview) return;
      if (day?.date === selectedDate) return;
      void load();
    }
    window.addEventListener(WATER_LOGGED_EVENT, onLogged);
    return () => window.removeEventListener(WATER_LOGGED_EVENT, onLogged);
  }, [load, day, selectedDate, preview]);

  function handleHide() {
    hidePanelToday(PANEL_ID, selectedDate);
    setHidden(true);
  }

  async function add(ml: number) {
    setLoading(true);
    const clientRequestId = newClientRequestId();
    try {
      const resp = await fetch(withBasePath("/api/water"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: selectedDate, ml, clientRequestId }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as WaterResponse & { entry?: { id?: string } };
        setTotalMl(data.totalMl);
        setTarget(data.target);
        setOptimisticWaterTotal(selectedDate, data.totalMl, { target: data.target });
        trackWaterLoggedGoal();
        notifyWaterLogged();
        rememberUsed(ml);
        if (data.entry?.id) showWaterUndo({ ml, date: selectedDate, serverId: data.entry.id });
        onChanged?.();
        return;
      }
      // HTTP errors are not offline — leave total unchanged.
    } catch {
      // Network flake — queue so taps are not lost (never trust navigator.onLine).
      const draftId = enqueueWaterDraft(selectedDate, ml, clientRequestId);
      setTotalMl((value) => value + ml);
      trackWaterLoggedGoal();
      notifyWaterLogged();
      rememberUsed(ml);
      showWaterUndo({ ml, date: selectedDate, draftId });
      onChanged?.();
    } finally {
      setLoading(false);
    }
  }

  if (hidden) {
    return (
      <button
        type="button"
        id="water-tracker"
        className="flex w-full scroll-mt-4 items-center justify-between gap-2 rounded-2xl border border-dashed border-[var(--border-quiet)] bg-[var(--accent-water-soft)]/40 px-4 py-2.5 text-sm text-[var(--muted-strong)] hover:border-[var(--accent-water)]/50"
        onClick={() => {
          showPanelToday(PANEL_ID, selectedDate);
          setHidden(false);
        }}
      >
        <span>
          Вода — {formatWaterOf(totalMl, target)}
        </span>
        <span className="text-xs">Показать</span>
      </button>
    );
  }

  const pct = Math.min(100, Math.round((totalMl / Math.max(1, target)) * 100));
  const done = pct >= 100;
  const glasses = Math.floor(totalMl / 250);
  const remaining = Math.max(0, target - totalMl);
  const r = 28;
  const circ = 2 * Math.PI * r;
  const dash = (pct / 100) * circ;

  const chips = (
    <div className="chip-row-fill">
      {amounts.map((ml) => (
        <button
          key={ml}
          type="button"
          className="chip min-h-11 justify-center font-semibold tabular-nums text-[var(--accent-ink)]"
          style={{ background: "var(--accent-water-soft)" }}
          disabled={loading}
          onClick={() => void add(ml)}
        >
          {formatWaterDelta(ml)}
        </button>
      ))}
    </div>
  );

  if (compact) {
    const level = waterFillRatio(totalMl, target);
    const primary = amounts[0] ?? 250;
    return (
      <section id="water-tracker" className="water-tile scroll-mt-4" aria-label="Вода">
        <div className="water-tile__level" style={{ height: `${level * 100}%` }} aria-hidden>
          <span className="water-tile__wave cv-anim-wave" />
          <span className="water-tile__fill" />
        </div>
        <div className="water-tile__head">
          <h2 className="water-tile__title">
            <DropIcon />
            Вода
          </h2>
          <button
            type="button"
            className="water-tile__plus"
            aria-label="Добавить воду"
            disabled={loading}
            onClick={() => void add(primary)}
          >
            <PlusIcon />
          </button>
        </div>
        <p className="water-tile__amount ds-number-lg">{formatWaterOf(totalMl, target)}</p>
        <p className="water-tile__note ds-meta">
          {done ? "Норма выполнена" : remaining > 0 ? `Осталось ${formatWaterLiters(remaining)} л` : "Быстрые кнопки"}
          {glasses > 0 ? ` · ≈ ${glasses} ст.` : ""}
        </p>
        <div className="water-tile__chips">{chips}</div>
        <div className="water-tile__scale">
          <WaterScale totalMl={totalMl} targetMl={target} />
        </div>
        <button type="button" className="btn-quiet water-tile__hide text-[var(--muted)]" onClick={handleHide}>
          Скрыть
        </button>
      </section>
    );
  }

  return (
    <section
      id="water-tracker"
      className="overflow-hidden scroll-mt-4 rounded-[var(--radius-lg)] border border-[var(--border-quiet)] bg-[var(--surface-mist)]/50"
    >
      <div className="border-b border-[var(--border-quiet)] bg-[var(--accent-water-soft)]/70 px-4 py-3 md:px-5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-semibold tracking-tight text-[var(--accent-ink)]">
                Вода
              </h2>
            </div>
            <p className="mt-0.5 text-sm text-[var(--muted-strong)]">
              {formatWaterOf(totalMl, target)}
              {remaining > 0 ? ` · осталось ${formatWaterLiters(remaining)} л` : " · норма выполнена"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative shrink-0">
              <svg width="64" height="64" viewBox="0 0 72 72" aria-hidden>
                <circle cx="36" cy="36" r={r} fill="none" stroke="var(--accent-water-soft)" strokeWidth="5" />
                <circle
                  cx="36"
                  cy="36"
                  r={r}
                  fill="none"
                  stroke={done ? "var(--accent)" : "var(--accent-water)"}
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={`${dash} ${circ}`}
                  strokeDashoffset={circ / 4}
                  className="transition-all duration-500"
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-[var(--accent-ink)]">
                {done ? "✓" : `${pct}%`}
              </span>
            </div>
            <button type="button" className="btn-quiet text-[var(--accent-ink)]" onClick={handleHide}>
              Скрыть
            </button>
          </div>
        </div>
      </div>

      <div className="px-4 py-3 md:px-5">
        {showTip ? (
          <div className="mb-3 rounded-xl border border-[var(--border-quiet)] bg-[var(--accent-water-soft)]/80 px-3 py-2.5 text-sm text-[var(--accent-ink)]">
            <p className="font-medium">
              Норма воды — {formatWaterLiters(target)} л в день
              {target !== WATER_DAILY_TARGET_ML ? " (ваша цель из профиля)" : ""}.
            </p>
            <p className="mt-1 text-xs text-[var(--muted-strong)]">
              Жмите быстрые кнопки после каждого стакана — так проще держать привычку.
            </p>
            <button
              type="button"
              className="mt-2 text-xs font-semibold text-[var(--accent-ink)] underline-offset-2 hover:underline"
              onClick={() => {
                markWaterTipSeen();
                setShowTip(false);
              }}
            >
              Понятно
            </button>
          </div>
        ) : null}
        <p className="mb-3 text-xs text-[var(--muted)]">
          {glasses > 0
            ? `≈ ${glasses} ${glasses === 1 ? "стакан" : glasses < 5 ? "стакана" : "стаканов"}`
            : "Быстрые кнопки — добавьте стакан воды"}
        </p>
        {chips}
        <WaterScale totalMl={totalMl} targetMl={target} />
      </div>
    </section>
  );
}

function DropIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
      <path
        fill="currentColor"
        d="M12 2.2c.4 2.6 4.8 7.4 4.8 11.2A4.8 4.8 0 0 1 7.2 13.4C7.2 9.6 11.6 4.8 12 2.2z"
      />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
      <path d="M12 5v14M5 12h14" strokeLinecap="round" />
    </svg>
  );
}
