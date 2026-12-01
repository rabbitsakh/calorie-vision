"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useBannerWinner } from "@/components/BannerPriority";
import { isUrgentBanner } from "@/lib/banner-priority";
import { toDateKeyTz } from "@/lib/dates";
import { notifyDietTargetsChanged } from "@/lib/diet-refresh";
import { hourInTimezone } from "@/lib/meal-type";
import { newClientRequestId } from "@/lib/meal-request-id";
import {
  MORNING_DISMISS_KEY,
  MORNING_DONE_KEY,
  morningCardState,
  parseMorningDone,
} from "@/lib/morning-card";
import { requestOpenWeightQuick } from "@/lib/open-weight-quick";
import { notifyWaterLogged } from "@/lib/open-water-quick";
import { withBasePath } from "@/lib/paths";
import { useTimezone } from "@/lib/use-timezone";
import { enqueueWaterDraft } from "@/lib/water-draft-queue";
import { formatWaterDelta } from "@/lib/water-display";
import { useWaterPresets } from "@/components/useWaterPresets";

type PlanRoutine = { id: string; name: string };

function readDismissed(today: string): boolean {
  try {
    return window.localStorage.getItem(MORNING_DISMISS_KEY) === today;
  } catch {
    return false;
  }
}

export function MorningCard({
  today,
  preview,
}: {
  today: string;
  preview?: { weightKg: number | null; glassMl: number; workoutName: string | null; urgent?: boolean };
}) {
  const timezone = useTimezone();
  const winner = useBannerWinner();
  const { amounts, rememberUsed } = useWaterPresets();
  const [hour, setHour] = useState(() => hourInTimezone(new Date(), timezone));
  const [dismissed, setDismissed] = useState(false);
  const [weightLogged, setWeightLogged] = useState(false);
  const [lastKg, setLastKg] = useState<number | null>(null);
  const [waterDone, setWaterDone] = useState(false);
  const [workoutDone, setWorkoutDone] = useState(false);
  const [planned, setPlanned] = useState<PlanRoutine | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState<"weight" | "water" | null>(null);

  useEffect(() => {
    setHour(hourInTimezone(new Date(), timezone));
    setDismissed(readDismissed(today));
    try {
      const done = parseMorningDone(JSON.parse(window.localStorage.getItem(MORNING_DONE_KEY) ?? "null"), today);
      setWaterDone(done.water);
      setWorkoutDone(done.workout);
    } catch {
      setWaterDone(false);
      setWorkoutDone(false);
    }
  }, [today, timezone]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [weights, water, plan] = await Promise.all([
          fetch(withBasePath("/api/weights?limit=8")),
          fetch(withBasePath(`/api/water?date=${encodeURIComponent(today)}`)),
          fetch(withBasePath(`/api/workouts/plan?date=${encodeURIComponent(today)}`)),
        ]);
        if (cancelled) return;
        if (weights.ok) {
          const data = (await weights.json()) as {
            entries?: Array<{ date: string; weightKg: number }>;
            currentWeightKg?: number | null;
          };
          const todayEntry = data.entries?.find((entry) => entry.date === today);
          setWeightLogged(Boolean(todayEntry));
          const kg = todayEntry?.weightKg ?? data.currentWeightKg ?? null;
          setLastKg(typeof kg === "number" && kg > 0 ? kg : null);
        }
        if (water.ok) {
          const data = (await water.json()) as { totalMl?: number };
          if ((data.totalMl ?? 0) > 0) setWaterDone(true);
        }
        if (plan.ok) {
          const data = (await plan.json()) as { today?: PlanRoutine[] };
          setPlanned(data.today?.[0] ?? null);
        }
      } catch {
        // карточка просто не покажет то, что не загрузилось
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [today]);

  const markDone = useCallback(
    (patch: { water?: boolean; workout?: boolean }) => {
      const next = {
        date: today,
        water: patch.water ?? waterDone,
        workout: patch.workout ?? workoutDone,
      };
      if (patch.water) setWaterDone(true);
      if (patch.workout) setWorkoutDone(true);
      try {
        window.localStorage.setItem(MORNING_DONE_KEY, JSON.stringify(next));
      } catch {
        // private mode
      }
    },
    [today, waterDone, workoutDone],
  );

  const state = morningCardState({
    hour: preview ? 8 : hour,
    dismissed: preview ? false : dismissed,
    urgent: preview ? Boolean(preview.urgent) : isUrgentBanner(winner),
    weightLogged: preview ? false : weightLogged,
    waterDone: preview ? false : waterDone,
    workoutPlanned: preview ? Boolean(preview.workoutName) : Boolean(planned),
    workoutDone: preview ? false : workoutDone,
  });

  if ((!preview && !ready) || !state.show) return null;

  const glass = preview?.glassMl ?? amounts[0] ?? 250;
  const shownKg = preview ? preview.weightKg : lastKg;
  const workoutName = preview?.workoutName ?? planned?.name ?? null;

  async function logWeight() {
    if (shownKg == null || weightLogged) {
      requestOpenWeightQuick();
      return;
    }
    setBusy("weight");
    const measuredAt = new Date().toISOString();
    try {
      const response = await fetch(withBasePath("/api/weights"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: today,
          weightKg: shownKg,
          measuredAt,
          note: null,
          clientRequestId: newClientRequestId(),
        }),
      });
      if (response.ok || response.status === 409) {
        setWeightLogged(true);
        notifyDietTargetsChanged();
        return;
      }
      requestOpenWeightQuick();
    } catch {
      requestOpenWeightQuick();
    } finally {
      setBusy(null);
    }
  }

  async function logWater() {
    setBusy("water");
    const clientRequestId = newClientRequestId();
    try {
      const response = await fetch(withBasePath("/api/water"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: today, ml: glass, clientRequestId }),
      });
      if (!response.ok) throw new Error("water");
      notifyWaterLogged();
      rememberUsed(glass);
      markDone({ water: true });
    } catch {
      enqueueWaterDraft(today, glass, clientRequestId);
      notifyWaterLogged();
      markDone({ water: true });
    } finally {
      setBusy(null);
    }
  }

  const dateKey = toDateKeyTz(new Date(), timezone);

  return (
    <section className="morning-card" aria-label="Доброе утро" data-testid="morning-card">
      <div className="morning-card__head">
        <div>
          <p className="ds-meta">Сейчас</p>
          <h2 className="ds-title">Доброе утро</h2>
        </div>
        <button
          type="button"
          className="morning-card__close"
          aria-label="Скрыть до завтра"
          onClick={() => {
            setDismissed(true);
            try {
              window.localStorage.setItem(MORNING_DISMISS_KEY, dateKey || today);
            } catch {
              // private mode
            }
          }}
        >
          ×
        </button>
      </div>
      <div className="morning-card__actions">
        {state.weight ? (
          <button type="button" className="chip" disabled={busy === "weight"} onClick={() => void logWeight()}>
            {shownKg != null ? `Вес ${String(shownKg).replace(".", ",")} кг` : "Записать вес"}
          </button>
        ) : null}
        {state.water ? (
          <button type="button" className="chip" disabled={busy === "water"} onClick={() => void logWater()}>
            {formatWaterDelta(glass)}
          </button>
        ) : null}
        {state.workout && workoutName ? (
          <Link className="chip" href={withBasePath("/workouts")} onClick={() => markDone({ workout: true })}>
            {workoutName}
          </Link>
        ) : null}
      </div>
    </section>
  );
}
