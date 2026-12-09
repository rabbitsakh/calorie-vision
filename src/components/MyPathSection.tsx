"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CollectionEntryLink } from "@/components/CollectionEntryLink";
import { SeaPathPanel } from "@/components/SeaPath";
import { StreakWidget } from "@/components/StreakWidget";
import { nextBadgeHint, type BadgeStatsSnapshot } from "@/lib/badges";
import { withBasePath } from "@/lib/paths";
import { friendlyError, OFFLINE_SHOW_LATER } from "@/lib/read-api-json";
import { pluralDays } from "@/lib/russian-text";

export type MyPathSnapshot = {
  streak: number;
  freezeAvailable: boolean;
  chestsReady: number;
  chestFilled: number;
  sets: Array<{ key: string; title: string; filled: number; total: number }>;
  earned: string[];
  nextBadge: string | null;
  records: string[];
};

type LeafView = { readyCount?: number; filled?: number };
type BadgePayload = {
  badges?: Array<{ key: string; title: string; unlocked?: boolean }>;
  stats?: BadgeStatsSnapshot;
};
type CollectionPayload = {
  sets?: Array<{ key: string; title: string; filled: number; total: number }>;
};
type WorkoutPayload = {
  sessions?: Array<{ prLabels?: string[] }>;
};
type StreakPayload = { streak?: number; freezeAvailable?: boolean };

async function loadMyPath(today: string): Promise<MyPathSnapshot | null> {
  const [streakRes, badgeRes, collectionRes, leafRes, workoutRes] = await Promise.all([
    fetch(withBasePath(`/api/streak?today=${today}`)),
    fetch(withBasePath("/api/badges")),
    fetch(withBasePath("/api/collection")),
    fetch(withBasePath("/api/leaf-chest")),
    fetch(withBasePath("/api/workouts?limit=30")),
  ]);
  if (!streakRes.ok || !badgeRes.ok || !collectionRes.ok) return null;
  const streak = (await streakRes.json()) as StreakPayload;
  const badges = (await badgeRes.json()) as BadgePayload;
  const collection = (await collectionRes.json()) as CollectionPayload;
  const leaf = leafRes.ok ? ((await leafRes.json()) as LeafView) : {};
  const workouts = workoutRes.ok ? ((await workoutRes.json()) as WorkoutPayload) : {};
  const earnedRows = (badges.badges ?? []).filter((badge) => badge.unlocked);
  const hint = badges.stats
    ? nextBadgeHint(
        earnedRows.map((badge) => badge.key),
        badges.stats,
      )
    : null;
  const records = [
    ...new Set((workouts.sessions ?? []).flatMap((session) => session.prLabels ?? []).filter(Boolean)),
  ].slice(0, 5);
  return {
    streak: streak.streak ?? 0,
    freezeAvailable: streak.freezeAvailable !== false,
    chestsReady: leaf.readyCount ?? 0,
    chestFilled: leaf.filled ?? 0,
    sets: (collection.sets ?? []).slice(0, 3),
    earned: earnedRows.map((badge) => badge.title).slice(0, 6),
    nextBadge: hint ? `${hint.title}: ${hint.current} из ${hint.target}` : null,
    records,
  };
}

export function MyPathSection({
  today,
  snapshot,
}: {
  today: string;
  snapshot?: MyPathSnapshot;
}) {
  const [data, setData] = useState<MyPathSnapshot | null>(snapshot ?? null);
  const [offlineNote, setOfflineNote] = useState<string | null>(null);

  useEffect(() => {
    if (snapshot) {
      setData(snapshot);
      setOfflineNote(null);
      return;
    }
    let cancelled = false;
    void loadMyPath(today)
      .then((next) => {
        if (cancelled) return;
        setOfflineNote(null);
        setData(
          next ?? {
            streak: 0,
            freezeAvailable: true,
            chestsReady: 0,
            chestFilled: 0,
            sets: [],
            earned: [],
            nextBadge: null,
            records: [],
          },
        );
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setOfflineNote(friendlyError(error, OFFLINE_SHOW_LATER, OFFLINE_SHOW_LATER));
        setData(null);
      });
    return () => {
      cancelled = true;
    };
  }, [snapshot, today]);

  return (
    <section id="my-path" className="stats-chart-block" data-testid="my-path" aria-label="Мой путь">
      <h2 className="text-lg font-bold text-[var(--foreground)]">Мой путь</h2>
      <p className="mt-1 text-sm text-[var(--muted-strong)]">Серия, сундуки, коллекция, значки и рекорды зала.</p>
      <div className="mt-3">
        {snapshot ? (
          <p className="text-sm font-semibold text-[var(--foreground)]" data-testid="streak-shield">
            {data ? `${data.streak} ${pluralDays(data.streak)}` : "Серия"}
            {data?.freezeAvailable ? " · запас на неделю: 1" : ""}
          </p>
        ) : (
          <StreakWidget selectedDate={today} refreshKey={0} compact />
        )}
      </div>
      {data ? (
        <div className="mt-4 flex flex-col gap-4">
          <div>
            <p className="text-sm font-semibold text-[var(--foreground)]">Сундуки</p>
            <p className="text-sm text-[var(--muted-strong)]">
              {data.chestsReady > 0
                ? `Готово к открытию: ${data.chestsReady}`
                : `До следующего: ${data.chestFilled} из 3 листков`}
            </p>
          </div>
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-[var(--foreground)]">Коллекция</p>
              <CollectionEntryLink>Открыть коллекцию</CollectionEntryLink>
            </div>
            <ul className="mt-2 flex flex-col gap-2">
              {data.sets.map((set) => (
                <li key={set.key} className="text-sm text-[var(--muted-strong)]">
                  <span className="font-semibold text-[var(--foreground)]">{set.title}</span>
                  {` ${set.filled} из ${set.total}`}
                  <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-[var(--accent-soft)]">
                    <span
                      className="block h-full bg-[var(--accent)]"
                      style={{ width: `${set.total > 0 ? Math.round((set.filled / set.total) * 100) : 0}%` }}
                    />
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold text-[var(--foreground)]">Значки</p>
            <p className="text-sm text-[var(--muted-strong)]">
              {data.earned.length > 0 ? data.earned.join(", ") : "Пока нет полученных значков"}
            </p>
            {data.nextBadge ? (
              <p className="mt-1 text-sm text-[var(--muted-strong)]">Дальше: {data.nextBadge}</p>
            ) : null}
          </div>
          <div>
            <p className="text-sm font-semibold text-[var(--foreground)]">Рекорды зала</p>
            {data.records.length > 0 ? (
              <ul className="mt-1 flex flex-col gap-1 text-sm text-[var(--muted-strong)]">
                {data.records.map((record) => (
                  <li key={record}>{record}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[var(--muted-strong)]">Рекорды появятся после подходов с весом.</p>
            )}
            <Link
              href={withBasePath("/workouts")}
              className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-[var(--accent-ink)]"
            >
              Открыть зал
            </Link>
          </div>
          <SeaPathPanel />
        </div>
      ) : offlineNote ? (
        <p className="mt-3 text-sm text-[var(--muted)]">{offlineNote}</p>
      ) : (
        <p className="mt-3 text-sm text-[var(--muted)]">Собираем путь…</p>
      )}
    </section>
  );
}
