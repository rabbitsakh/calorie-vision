/**
 * Стартовые квесты первых 7 дней с регистрации.
 * Пропущенный день не сгорает: на сегодня берётся первый незакрытый квест из уже наступивших.
 */

import { toDateKeyTz } from "@/lib/dates";

export const STARTER_QUESTS = [
  {
    id: "photo_meal",
    title: "Сфотографируй приём",
    doneHint: "Есть фото в дневнике",
  },
  {
    id: "water_goal",
    title: "Дойди по воде",
    doneHint: "Норма воды за день",
  },
  {
    id: "repeat_yesterday",
    title: "Повтори вчерашнее блюдо",
    doneHint: "Есть повтор",
  },
  {
    id: "log_weight",
    title: "Запиши вес",
    doneHint: "Вес в дневнике",
  },
  {
    id: "move",
    title: "Тренировка или прогулка",
    doneHint: "Движение отмечено",
  },
  {
    id: "open_progress",
    title: "Загляни в Прогресс",
    doneHint: "Экран открыт",
  },
  {
    id: "week_summary",
    title: "Итог недели",
    doneHint: "Неделя просмотрена",
  },
] as const;

export type StarterQuestId = (typeof STARTER_QUESTS)[number]["id"];

export type StarterSignals = Record<StarterQuestId, boolean>;

export const STARTER_SIGNALS_KEY = "cv-starter-signals-v1";

export function emptyStarterSignals(): StarterSignals {
  return {
    photo_meal: false,
    water_goal: false,
    repeat_yesterday: false,
    log_weight: false,
    move: false,
    open_progress: false,
    week_summary: false,
  };
}

/** 0 — день регистрации. null, если даты нет: старые сессии не получают стартовую неделю. */
export function registrationDayIndex(
  createdAtIso: string | null | undefined,
  todayKey: string,
  timeZone?: string | null,
): number | null {
  if (!createdAtIso || !/^\d{4}-\d{2}-\d{2}$/.test(todayKey)) return null;
  const created = new Date(createdAtIso);
  if (Number.isNaN(created.getTime())) return null;
  const createdKey = toDateKeyTz(created, timeZone);
  const start = Date.parse(`${createdKey}T12:00:00Z`);
  const today = Date.parse(`${todayKey}T12:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(today)) return null;
  return Math.max(0, Math.round((today - start) / 86_400_000));
}

export function mergeStarterSignals(
  stored: Partial<StarterSignals> | null | undefined,
  observed: Partial<StarterSignals> | null | undefined,
): StarterSignals {
  const base = emptyStarterSignals();
  for (const quest of STARTER_QUESTS) {
    base[quest.id] = Boolean(stored?.[quest.id] || observed?.[quest.id]);
  }
  return base;
}

export type StarterQuestView = {
  id: StarterQuestId;
  title: string;
  doneHint: string;
  done: boolean;
  /** Квест с прошлого дня, который не закрыли. */
  carried: boolean;
};

/**
 * День 0..6 — стартовый квест. С 7-го календарного дня после регистрации (индекс ≥ 7) — null.
 * Если сегодняшний квест уже сделан раньше, показываем его выполненным.
 */
export function pickStarterQuest(
  dayIndex: number | null | undefined,
  signals: StarterSignals,
): StarterQuestView | null {
  if (dayIndex == null || dayIndex < 0 || dayIndex >= STARTER_QUESTS.length) return null;
  const limit = Math.min(dayIndex, STARTER_QUESTS.length - 1);
  for (let i = 0; i <= limit; i += 1) {
    const quest = STARTER_QUESTS[i]!;
    if (!signals[quest.id]) {
      return {
        id: quest.id,
        title: quest.title,
        doneHint: quest.doneHint,
        done: false,
        carried: i < dayIndex,
      };
    }
  }
  const today = STARTER_QUESTS[limit]!;
  return {
    id: today.id,
    title: today.title,
    doneHint: today.doneHint,
    done: true,
    carried: false,
  };
}

export type QuestLike = {
  id: string;
  title: string;
  done: boolean;
  doneHint: string;
  bonus?: boolean;
};

/** Стартовый квест заменяет один обычный, список не растёт. */
export function applyStarterQuest<T extends QuestLike>(
  quests: T[],
  starter: StarterQuestView | null,
): T[] {
  if (!starter || quests.length === 0) return quests;
  const replaceId =
    starter.id === "water_goal"
      ? "drink_water"
      : starter.id === "move"
        ? "gym_today"
        : "log_meal";
  const index = quests.findIndex((quest) => quest.id === replaceId);
  const target = index >= 0 ? index : 0;
  return quests.map((quest, i) =>
    i === target
      ? {
          ...quest,
          id: starter.id,
          title: starter.title,
          done: starter.done,
          doneHint: starter.doneHint,
          bonus: quest.bonus,
        }
      : quest,
  );
}

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function readStarterSignals(store: Storage | null = storage()): Partial<StarterSignals> {
  if (!store) return {};
  try {
    const raw = store.getItem(STARTER_SIGNALS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<StarterSignals>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function markStarterSignal(id: StarterQuestId, store: Storage | null = storage()): void {
  if (!store) return;
  try {
    const current = readStarterSignals(store);
    if (current[id]) return;
    store.setItem(STARTER_SIGNALS_KEY, JSON.stringify({ ...current, [id]: true }));
  } catch {
    // квота или приватный режим
  }
}
