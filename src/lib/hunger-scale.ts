/**
 * Шкала голода 1–5. Пустое значение допустимо: запись еды от него не зависит.
 * 1 — совсем не голоден, 5 — очень голоден.
 */

export const HUNGER_PROMPT_MS = 8_000;

export const HUNGER_LEVELS = [
  { value: 1, label: "совсем не голоден" },
  { value: 2, label: "слабо" },
  { value: 3, label: "средне" },
  { value: 4, label: "голоден" },
  { value: 5, label: "очень голоден" },
] as const;

export type HungerWhich = "до еды" | "после еды";

export type HungerRead =
  | { ok: true; value: number | null }
  | { ok: false; error: string };

/** Нет поля, null и пустая строка — голод не задан. Мусор и числа вне 1–5 — ошибка. */
export function readHunger(value: unknown, which: HungerWhich): HungerRead {
  if (value == null || value === "") return { ok: true, value: null };
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 5) {
    return { ok: false, error: `Голод ${which} — число от 1 до 5` };
  }
  return { ok: true, value };
}

/** Подпись на карточке приёма. Без значения — пусто, карточку не раздуваем. */
export function hungerCaption(
  before: number | null | undefined,
  after?: number | null,
): string | null {
  const parts: string[] = [];
  const beforeRead = readHunger(before ?? null, "до еды");
  const afterRead = readHunger(after ?? null, "после еды");
  if (beforeRead.ok && beforeRead.value != null) parts.push(`до еды: ${beforeRead.value}`);
  if (afterRead.ok && afterRead.value != null) parts.push(`после: ${afterRead.value}`);
  return parts.length > 0 ? parts.join(" · ") : null;
}

type FreshMeal = {
  id: string;
  createdAt: string;
  hungerBefore?: number | null;
};

/**
 * Одна плашка на самую свежую запись без голода, пока не вышли 8 секунд.
 * Несколько копий «как вчера» не получают стопку вопросов.
 */
export function newestHungerPromptId(
  entries: readonly FreshMeal[],
  now: number,
  ttlMs = HUNGER_PROMPT_MS,
): string | null {
  let best: { id: string; at: number } | null = null;
  for (const entry of entries) {
    if (entry.hungerBefore != null) continue;
    const at = Date.parse(entry.createdAt);
    if (!Number.isFinite(at)) continue;
    const age = now - at;
    if (age > ttlMs || age < -2_000) continue;
    if (!best || at > best.at) best = { id: entry.id, at };
  }
  return best?.id ?? null;
}
