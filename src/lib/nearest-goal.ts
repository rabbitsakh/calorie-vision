/**
 * Одна ближайшая цель по оставшемуся числу шагов.
 * При равном остатке побеждает больший прогресс, затем челлендж, набор, значок.
 */

export type NearestGoalKind = "challenge" | "collection" | "badge";

export type NearestGoalCandidate = {
  kind: NearestGoalKind;
  key: string;
  title: string;
  current: number;
  target: number;
  /** Подпись единицы: «запись», «тренировка», «предмет», «день». */
  unit: "record" | "workout" | "item" | "day";
  href: string;
};

export type NearestGoal = {
  kind: NearestGoalKind;
  key: string;
  href: string;
  effort: number;
  text: string;
};

const KIND_RANK: Record<NearestGoalKind, number> = {
  challenge: 0,
  collection: 1,
  badge: 2,
};

function ru(count: number, one: string, few: string, many: string): string {
  const mod10 = Math.abs(count) % 10;
  const mod100 = Math.abs(count) % 100;
  if (mod100 >= 11 && mod100 <= 14) return many;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}

function unitPhrase(count: number, unit: NearestGoalCandidate["unit"]): string {
  if (unit === "record") return ru(count, "запись", "записи", "записей");
  if (unit === "workout") return ru(count, "тренировка", "тренировки", "тренировок");
  if (unit === "item") return ru(count, "предмет", "предмета", "предметов");
  return ru(count, "день", "дня", "дней");
}

export function nearestGoalText(goal: Pick<NearestGoalCandidate, "kind" | "title" | "unit">, effort: number): string {
  const noun = unitPhrase(effort, goal.unit);
  if (goal.kind === "collection") return `Ещё ${effort} ${noun} до набора ${goal.title}`;
  if (goal.kind === "challenge") return `${effort} ${noun} до челленджа`;
  return `${effort} ${noun} до значка ${goal.title}`;
}

/** Нет кандидатов или всё уже собрано — нечего показывать. */
export function pickNearestGoal(candidates: readonly NearestGoalCandidate[] | null | undefined): NearestGoal | null {
  if (!candidates || candidates.length === 0) return null;
  let best: { goal: NearestGoalCandidate; effort: number; ratio: number } | null = null;
  for (const goal of candidates) {
    if (!(goal.target > 0) || goal.current >= goal.target) continue;
    const effort = goal.target - goal.current;
    const ratio = goal.current / goal.target;
    if (
      !best ||
      effort < best.effort ||
      (effort === best.effort && ratio > best.ratio) ||
      (effort === best.effort &&
        ratio === best.ratio &&
        KIND_RANK[goal.kind] < KIND_RANK[best.goal.kind])
    ) {
      best = { goal, effort, ratio };
    }
  }
  if (!best) return null;
  return {
    kind: best.goal.kind,
    key: best.goal.key,
    href: best.goal.href,
    effort: best.effort,
    text: nearestGoalText(best.goal, best.effort),
  };
}
