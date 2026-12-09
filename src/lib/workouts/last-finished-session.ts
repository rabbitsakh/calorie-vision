/**
 * Pick the most recent finished (or best-effort) session to one-tap repeat.
 * Expects sessions already sorted newest-first (API default).
 */

export type LastFinishedCandidate = {
  id: string;
  date: string;
  muscleLabels: string[];
  cardioOnly: boolean;
  exerciseCount: number;
  clockStatus?: string | null;
  endedAt?: string | null;
};

export function isFinishedSession(s: LastFinishedCandidate): boolean {
  return s.clockStatus === "finished" || Boolean(s.endedAt);
}

/** Prefer finished; else newest with exercises. Skip local offline ids. */
export function pickLastFinishedSession<T extends LastFinishedCandidate>(
  sessions: T[],
  opts?: { skipLocal?: boolean },
): T | null {
  const skipLocal = opts?.skipLocal !== false;
  const usable = sessions.filter((s) => {
    if (!s.id) return false;
    if (skipLocal && s.id.startsWith("local-sess-")) return false;
    return true;
  });
  const finished = usable.find(isFinishedSession);
  if (finished) return finished;
  return usable.find((s) => s.exerciseCount > 0) ?? null;
}

/** Up to `limit` finished sessions for a «повторить другую» picker (newest first). */
export function pickRecentFinishedSessions<T extends LastFinishedCandidate>(
  sessions: T[],
  limit = 5,
  opts?: { skipLocal?: boolean },
): T[] {
  const skipLocal = opts?.skipLocal !== false;
  const out: T[] = [];
  for (const s of sessions) {
    if (!s.id) continue;
    if (skipLocal && s.id.startsWith("local-sess-")) continue;
    if (!isFinishedSession(s) && !(s.exerciseCount > 0)) continue;
    out.push(s);
    if (out.length >= limit) break;
  }
  return out;
}

export function lastSessionRepeatLabel(s: LastFinishedCandidate): string {
  return s.cardioOnly ? "Повторить кардио" : "Повторить последнюю";
}

export function lastSessionRepeatHint(s: LastFinishedCandidate): string {
  const muscles = s.muscleLabels.filter(Boolean).join(" · ");
  const base = muscles || (s.cardioOnly ? "Кардио" : "Тренировка");
  if (s.exerciseCount > 0) {
    return `${base} · ${s.exerciseCount} упр.`;
  }
  return base;
}

/** «5 дек · Тренировка» вместо сырого MM-DD. */
export function sessionRepeatChoiceLabel(s: LastFinishedCandidate): string {
  const muscles = s.muscleLabels.filter(Boolean).join(" · ");
  const base = muscles || (s.cardioOnly ? "Кардио" : "Тренировка");
  return `${formatSessionDay(s.date)} · ${base}`;
}

function formatSessionDay(dateKey: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return dateKey.slice(5);
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const formatted = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short" }).format(date);
  return formatted.replace(/\./g, "");
}
