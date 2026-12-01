/**
 * Порядок празднований. Меньший rank показывается раньше.
 * Полноэкранных сцен в день по-прежнему две, остальные становятся мягкими.
 */

export const FS_CELEBRATION_CAP = 2;

/** Короткое окно, в котором цели дня сливаются в одну сцену. */
export const DAY_GOAL_WINDOW_MS = 4_000;

export type CelebrationKind =
  | "weight-target"
  | "streak-milestone"
  | "chest"
  | "badge"
  | "week-perfect"
  | "day-goals"
  | "day-opened"
  | "checkin";

export type CelebrationPriority = {
  kind: CelebrationKind;
  rank: number;
  fullscreen: boolean;
  label: string;
};

export const CELEBRATION_PRIORITY: readonly CelebrationPriority[] = [
  { kind: "weight-target", rank: 10, fullscreen: true, label: "Цель по весу" },
  { kind: "streak-milestone", rank: 20, fullscreen: true, label: "Веха серии" },
  { kind: "chest", rank: 30, fullscreen: true, label: "Сундук" },
  { kind: "badge", rank: 40, fullscreen: true, label: "Значок" },
  { kind: "week-perfect", rank: 50, fullscreen: true, label: "Идеальная неделя" },
  { kind: "day-goals", rank: 60, fullscreen: true, label: "Цели дня" },
  { kind: "day-opened", rank: 70, fullscreen: false, label: "День открыт" },
  { kind: "checkin", rank: 80, fullscreen: false, label: "Чек-ин" },
];

export type DayGoalKind = "calories" | "water" | "protein";

export type DayGoalHit = {
  kind: DayGoalKind;
  title: string;
  at: number;
};

export type DayGoalScene = {
  merged: boolean;
  title: string;
  items: string[];
};

const DAY_GOAL_TITLE: Record<DayGoalKind, string> = {
  calories: "Калории",
  water: "Вода",
  protein: "Белок",
};

export function celebrationRank(kind: string): number {
  return CELEBRATION_PRIORITY.find((row) => row.kind === kind)?.rank ?? 1000;
}

export function sortCelebrationKinds(kinds: readonly string[]): string[] {
  return [...kinds].sort((a, b) => celebrationRank(a) - celebrationRank(b) || a.localeCompare(b, "ru"));
}

/** Полноэкранная сцена, пока не выбраны две за день. Иначе мягкая. */
export function celebrationMode(
  kind: string,
  fullscreenUsed: number,
  cap = FS_CELEBRATION_CAP,
): "fullscreen" | "soft" {
  const row = CELEBRATION_PRIORITY.find((item) => item.kind === kind);
  if (!row?.fullscreen) return "soft";
  if (fullscreenUsed >= cap) return "soft";
  return "fullscreen";
}

/**
 * Цели по калориям, воде и белку внутри окна становятся одной сценой «Цели дня».
 * Одна цель остаётся собой.
 */
export function mergeDayGoalHits(
  hits: readonly DayGoalHit[],
  windowMs = DAY_GOAL_WINDOW_MS,
): DayGoalScene | null {
  if (hits.length === 0) return null;
  const ordered = [...hits].sort((a, b) => a.at - b.at);
  const firstAt = ordered[0]!.at;
  const inside = ordered.filter((hit) => hit.at - firstAt <= windowMs && hit.at >= firstAt);
  const unique: DayGoalHit[] = [];
  for (const hit of inside) {
    if (!unique.some((item) => item.kind === hit.kind)) unique.push(hit);
  }
  if (unique.length === 0) return null;
  if (unique.length === 1) {
    const only = unique[0]!;
    return { merged: false, title: only.title, items: [DAY_GOAL_TITLE[only.kind]] };
  }
  return {
    merged: true,
    title: "Цели дня",
    items: unique.map((hit) => DAY_GOAL_TITLE[hit.kind]),
  };
}
