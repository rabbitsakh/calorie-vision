"use client";

import { useEffect, useState } from "react";
import { formatDateShort } from "@/lib/dates";
import { isWeightGoal, type WeightGoal } from "@/lib/diet";
import { withBasePath } from "@/lib/paths";
import { weightGoalDateRange, type WeightGoalRange } from "@/lib/stats-insights";

type ProfileResponse = {
  goal?: string | null;
  targetWeightKg?: number | null;
};

type WeightsResponse = {
  entries?: Array<{ date: string; weightKg: number }>;
};

export function WeightForecastCard({
  today,
  preview,
}: {
  today: string;
  preview?: WeightGoalRange | null;
}) {
  const [range, setRange] = useState<WeightGoalRange | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (preview !== undefined) return;
    let cancelled = false;
    void (async () => {
      try {
        const [profileRes, weightRes] = await Promise.all([
          fetch(withBasePath(`/api/profile?date=${today}`)),
          fetch(withBasePath("/api/weights?limit=40")),
        ]);
        if (!profileRes.ok || !weightRes.ok) {
          if (!cancelled) setRange(null);
          return;
        }
        const profile = (await profileRes.json()) as ProfileResponse;
        const weights = (await weightRes.json()) as WeightsResponse;
        const goal = isWeightGoal(profile.goal) ? (profile.goal as WeightGoal) : null;
        const next =
          goal && profile.targetWeightKg
            ? weightGoalDateRange({
                weighIns: (weights.entries ?? []).map((entry) => ({
                  date: entry.date,
                  kg: entry.weightKg,
                })),
                targetKg: profile.targetWeightKg,
                goal,
                today,
              })
            : null;
        if (!cancelled) setRange(next);
      } catch {
        if (!cancelled) setRange(null);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [preview, today]);

  const shown = preview !== undefined ? preview : ready ? range : null;
  if (!shown) return null;
  return (
    <section className="stats-chart-block" data-testid="weight-forecast" aria-label="Цель по весу">
      <h2 className="text-lg font-bold text-[var(--foreground)]">Цель по весу</h2>
      <p className="mt-1 text-sm tabular-nums text-[var(--foreground)]">
        {formatDateShort(shown.optimisticDate)} — {formatDateShort(shown.cautiousDate)}
      </p>
      <p className="mt-1 text-sm text-[var(--muted-strong)]">{shown.message}</p>
    </section>
  );
}
