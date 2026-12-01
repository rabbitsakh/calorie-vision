"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { badgeDef, getBadgeProgress, type BadgeStatsSnapshot } from "@/lib/badges";
import { isGamificationQuiet } from "@/lib/gamification-quiet";
import { pickNearestGoal, type NearestGoal, type NearestGoalCandidate } from "@/lib/nearest-goal";
import { withBasePath } from "@/lib/paths";

type BadgePayload = {
  badges?: Array<{ key: string; unlocked?: boolean }>;
  stats?: BadgeStatsSnapshot;
};

type CollectionPayload = {
  sets?: Array<{ key: string; title: string; filled: number; total: number }>;
};

type ChallengePayload = {
  active?: {
    challengeKey?: string;
    title?: string;
    progress?: number;
    target?: number;
    completed?: boolean;
  } | null;
};

function badgeUnit(key: string): NearestGoalCandidate["unit"] {
  if (key.startsWith("gym_") || key.startsWith("combo_")) return "workout";
  if (key.startsWith("meals_") || key === "first_log") return "record";
  return "day";
}

export function nearestGoalFromPayloads(
  badges: BadgePayload | null,
  collection: CollectionPayload | null,
  challenge: ChallengePayload | null,
): NearestGoal | null {
  const candidates: NearestGoalCandidate[] = [];
  const stats = badges?.stats;
  if (stats) {
    const earned = new Set((badges?.badges ?? []).filter((badge) => badge.unlocked).map((badge) => badge.key));
    for (const badge of badges?.badges ?? []) {
      if (earned.has(badge.key) && badge.unlocked) continue;
      const def = badgeDef(badge.key);
      const progress = getBadgeProgress(badge.key, stats);
      if (!def || !progress || progress.current >= progress.target) continue;
      candidates.push({
        kind: "badge",
        key: badge.key,
        title: def.title,
        current: progress.current,
        target: progress.target,
        unit: badgeUnit(badge.key),
        href: "/stats#my-path",
      });
    }
  }
  for (const set of collection?.sets ?? []) {
    candidates.push({
      kind: "collection",
      key: set.key,
      title: set.title,
      current: set.filled,
      target: set.total,
      unit: "item",
      href: "/collection",
    });
  }
  const active = challenge?.active;
  if (active && !active.completed && active.challengeKey && (active.target ?? 0) > (active.progress ?? 0)) {
    const gym = active.challengeKey.startsWith("gym_");
    candidates.push({
      kind: "challenge",
      key: active.challengeKey,
      title: active.title ?? "Челлендж",
      current: active.progress ?? 0,
      target: active.target ?? 0,
      unit: gym ? "workout" : "day",
      href: "/stats#plan-week",
    });
  }
  return pickNearestGoal(candidates);
}

export function NearestGoalPlaque({
  refreshKey = 0,
  preview,
}: {
  refreshKey?: number;
  preview?: NearestGoal | null;
}) {
  const [goal, setGoal] = useState<NearestGoal | null>(preview ?? null);

  useEffect(() => {
    if (preview !== undefined) {
      setGoal(preview);
      return;
    }
    if (isGamificationQuiet()) {
      setGoal(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const [badgeRes, collectionRes, challengeRes] = await Promise.all([
          fetch(withBasePath("/api/badges")),
          fetch(withBasePath("/api/collection")),
          fetch(withBasePath("/api/challenges")),
        ]);
        const next = nearestGoalFromPayloads(
          badgeRes.ok ? ((await badgeRes.json()) as BadgePayload) : null,
          collectionRes.ok ? ((await collectionRes.json()) as CollectionPayload) : null,
          challengeRes.ok ? ((await challengeRes.json()) as ChallengePayload) : null,
        );
        if (!cancelled) setGoal(next);
      } catch {
        if (!cancelled) setGoal(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [preview, refreshKey]);

  if (!goal) return null;
  return (
    <Link
      href={withBasePath(goal.href)}
      data-testid="nearest-goal"
      className="flex min-h-11 items-center rounded-[var(--radius-tile)] border border-[var(--border-hairline)] bg-[var(--card)] px-3 py-2 text-sm font-semibold text-[var(--foreground)] shadow-[var(--shadow-card)]"
    >
      {goal.text}
    </Link>
  );
}
