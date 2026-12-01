export type RepeatSourceSet = {
  weightKg?: number | null;
  reps?: number | null;
  distanceKm?: number | null;
  durationSec?: number | null;
  setType?: string | null;
  rpe?: number | null;
};

/** Повтор — план: вес и повторы остаются, отметки нет. */
export function repeatSetCreateData(source: RepeatSourceSet, sortOrder: number) {
  return {
    weightKg: source.weightKg ?? null,
    reps: source.reps ?? null,
    distanceKm: source.distanceKm ?? null,
    durationSec: source.durationSec ?? null,
    setType: source.setType ?? "working",
    completed: false as const,
    rpe: source.rpe ?? null,
    sortOrder,
  };
}

export function repeatSetsFromSource(sets: readonly RepeatSourceSet[]) {
  return sets.map((set, index) => repeatSetCreateData(set, index));
}

export function planHintLabel(input: {
  completed: boolean;
  weightKg: number | null;
  reps: number | null;
}): string | null {
  if (input.completed) return null;
  const kg = input.weightKg;
  const reps = input.reps;
  if ((kg == null || kg <= 0) && (reps == null || reps <= 0)) return null;
  const weight = kg != null && kg > 0 ? String(kg).replace(".", ",") : "0";
  const times = reps != null && reps > 0 ? String(reps) : "0";
  return `прошлый раз: ${weight}×${times}`;
}

export function incompleteSetIds(
  exercises: readonly { sets: readonly { id: string; completed: boolean }[] }[],
): string[] {
  return exercises.flatMap((exercise) =>
    exercise.sets.filter((set) => set.completed === false).map((set) => set.id),
  );
}

export type FinishIncompleteChoice = "drop" | "keep";

export function defaultFinishIncompleteChoice(): FinishIncompleteChoice {
  return "drop";
}

export function setIdsToDropOnFinish(
  exercises: readonly { sets: readonly { id: string; completed: boolean }[] }[],
  choice: FinishIncompleteChoice,
): string[] {
  if (choice !== "drop") return [];
  return incompleteSetIds(exercises);
}
