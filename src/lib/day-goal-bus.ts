/**
 * Очередь целей дня. За окно они уходят одной сценой в DayGoalsScene.
 */

import {
  DAY_GOAL_WINDOW_MS,
  mergeDayGoalHits,
  type DayGoalHit,
  type DayGoalScene,
} from "@/lib/celebration-priority";

type Listener = (scene: DayGoalScene) => void;

const listeners = new Set<Listener>();
let pending: DayGoalHit[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

function flush(): void {
  timer = null;
  const batch = pending;
  pending = [];
  const scene = mergeDayGoalHits(batch, DAY_GOAL_WINDOW_MS);
  if (!scene) return;
  for (const listener of listeners) listener(scene);
}

export function subscribeDayGoals(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function queueDayGoal(hit: DayGoalHit): void {
  if (pending.length > 0 && hit.at - pending[0]!.at > DAY_GOAL_WINDOW_MS) {
    if (timer) clearTimeout(timer);
    flush();
  }
  if (pending.some((item) => item.kind === hit.kind)) return;
  pending.push(hit);
  if (!timer) timer = setTimeout(flush, DAY_GOAL_WINDOW_MS);
}

export function resetDayGoalQueue(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  pending = [];
}
