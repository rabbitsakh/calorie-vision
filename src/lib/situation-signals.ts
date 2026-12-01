"use client";

/**
 * Час, пустой дневник и живая тренировка для показа наряда.
 * Читает уже лежащий кэш дня и локальные сессии. Отдельный poll не делает.
 * До снятия часов час = -1: ситуация не включается, остаётся сезон.
 */

import { useLayoutEffect, useState } from "react";
import { formatDateInput } from "@/lib/dates";
import { RATION_DAY_CACHE_KEY } from "@/lib/ration-day-cache";
import { RATION_DAY_CACHE_UPDATED_EVENT } from "@/lib/ration-day-cache-optimistic";
import { diaryEmptyFromCacheJson, isSituationWorkout, nextSituationClock, type SituationClock } from "@/lib/situation-outfit";
import { listLocalWorkoutSessions, subscribeLocalWorkoutSessions } from "@/lib/workout-local-session";

export type { SituationClock };

export function readSituationClock(now = new Date()): SituationClock {
  let raw: string | null = null;
  let sessions: ReturnType<typeof listLocalWorkoutSessions> = [];
  if (typeof window !== "undefined") {
    try {
      raw = window.localStorage.getItem(RATION_DAY_CACHE_KEY);
    } catch {
      raw = null;
    }
    try {
      sessions = listLocalWorkoutSessions();
    } catch {
      sessions = [];
    }
  }
  return {
    hour: now.getHours(),
    diaryEmpty: diaryEmptyFromCacheJson(raw, formatDateInput(now)),
    workoutActive: sessions.some((session) => isSituationWorkout(session)),
  };
}

const BEFORE_CLOCK: SituationClock = { hour: -1, diaryEmpty: false, workoutActive: false };

export function useSituationSignals(pathname: string): SituationClock & { pathname: string } {
  const [clock, setClock] = useState<SituationClock>(BEFORE_CLOCK);

  useLayoutEffect(() => {
    const refresh = () => {
      const next = readSituationClock();
      setClock((prev) => nextSituationClock(prev, next));
    };
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(RATION_DAY_CACHE_UPDATED_EVENT, refresh);
    const unsubscribe = subscribeLocalWorkoutSessions(refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(RATION_DAY_CACHE_UPDATED_EVENT, refresh);
      unsubscribe();
    };
  }, []);

  return { ...clock, pathname };
}
