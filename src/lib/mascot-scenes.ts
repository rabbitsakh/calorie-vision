/**
 * Фоны за маскотом на «Сегодня».
 * Сцена не пишется в надетый наряд: это отдельное поле гардероба.
 */

import { seasonalSkinForMonth } from "@/lib/mascot-skin";
import {
  isChefSituationHour,
  isNightSituationHour,
  isWorkoutsPath,
} from "@/lib/situation-outfit";

export const SCENE_IDS = ["kitchen", "gym", "shore", "snow"] as const;

export type SceneId = (typeof SCENE_IDS)[number];

export type SceneChoice = "auto" | "off" | SceneId;

export const SCENE_LABELS: Record<SceneId, string> = {
  kitchen: "Кухня",
  gym: "Зал",
  shore: "Берег",
  snow: "Снег",
};

const SCENE_SET = new Set<string>(SCENE_IDS);

export function isSceneId(value: string | null | undefined): value is SceneId {
  return Boolean(value && SCENE_SET.has(value));
}

export function parseSceneChoice(value: unknown): SceneChoice | null {
  if (value === "auto" || value === "off") return value;
  if (typeof value === "string" && isSceneId(value)) return value;
  return null;
}

/** Хотя бы один связанный наряд открывает фон. */
export function unlockedScenes(ownedIds: readonly string[]): SceneId[] {
  const owned = new Set(ownedIds);
  const scenes: SceneId[] = [];
  if (owned.has("chef")) scenes.push("kitchen");
  if (owned.has("sport") || owned.has("biker")) scenes.push("gym");
  if (owned.has("fisher") || owned.has("sailor")) scenes.push("shore");
  if (owned.has("dedmoroz") || owned.has("skier") || owned.has("pajama")) scenes.push("snow");
  return scenes;
}

export function sceneArtUrl(id: SceneId): string {
  return `/mascot/scenes/${id}.webp`;
}

export type SceneContext = {
  choice: SceneChoice;
  unlocked: readonly SceneId[];
  hour: number;
  pathname: string;
  diaryEmpty: boolean;
  workoutActive: boolean;
  /** Месяц 0–11. Зима — как у сезонного скина, без праздничного перекрытия. */
  month: number;
};

/**
 * Авто повторяет порядок ситуаций волны 1, затем зиму, затем берег.
 * Закрытый фон не показываем. «Выкл» и чужой id дают пустой фон.
 */
export function resolveDisplayedScene(input: SceneContext): SceneId | null {
  const unlocked = new Set(input.unlocked);
  if (input.choice === "off") return null;
  if (input.choice !== "auto") return unlocked.has(input.choice) ? input.choice : null;

  const open = (id: SceneId) => (unlocked.has(id) ? id : null);
  if (isNightSituationHour(input.hour)) {
    const snow = open("snow");
    if (snow) return snow;
  }
  if (isWorkoutsPath(input.pathname) || input.workoutActive) {
    const gym = open("gym");
    if (gym) return gym;
  }
  if (isChefSituationHour(input.hour) && input.diaryEmpty) {
    const kitchen = open("kitchen");
    if (kitchen) return kitchen;
  }
  if (seasonalSkinForMonth(input.month) === "winter") {
    const snow = open("snow");
    if (snow) return snow;
  }
  return open("shore");
}
