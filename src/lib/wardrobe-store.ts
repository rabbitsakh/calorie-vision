/**
 * Гардероб лежит в User.uiPrefsJson.wardrobe.
 * Чужие ключи (тема, вибрация, вода, тихий режим и то, что добавит другая волна) не трогаем.
 * Наряды в UserReward не пишем: те строки меняют шанс сундука и счётчик коллекции.
 */

import { GROWTH_STAGE_START, parseGrowthStage, type GrowthStage } from "@/lib/mascot-growth";
import {
  isSeasonalOutfit,
  type WardrobeEquipped,
} from "@/lib/mascot-outfits";
import { parseSceneChoice, type SceneChoice } from "@/lib/mascot-scenes";
import {
  isHolidayOutfitId,
  isIllustratedOutfitId,
  isSecretOutfitId,
  type HolidayOutfitId,
  type MascotOutfitId,
  type SecretOutfitId,
} from "@/lib/mascot-skin";

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

export type EarnedOutfitId = MascotOutfitId | SecretOutfitId | HolidayOutfitId;

export type WardrobePrefs = {
  equipped: WardrobeEquipped;
  earned: Partial<Record<EarnedOutfitId, string>>;
  scene: SceneChoice;
  growthStage: GrowthStage;
};

export function parseEquipped(value: unknown): WardrobeEquipped {
  if (value === "auto" || value === "default") return value;
  if (typeof value === "string" && isIllustratedOutfitId(value)) return value;
  return "auto";
}

function keepEarned(key: string, value: unknown): value is string {
  if (typeof value !== "string" || !DATE_KEY.test(value)) return false;
  return isSeasonalOutfit(key) || isSecretOutfitId(key) || isHolidayOutfitId(key);
}

function emptyPrefs(): WardrobePrefs {
  return { equipped: "auto", earned: {}, scene: "auto", growthStage: GROWTH_STAGE_START };
}

/** Мусор (строка, массив, чужой id) становится пустым гардеробом. */
export function readWardrobe(json: unknown): WardrobePrefs {
  if (!json || typeof json !== "object" || Array.isArray(json)) return emptyPrefs();
  const raw = (json as { wardrobe?: unknown }).wardrobe;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return emptyPrefs();
  const record = raw as {
    equipped?: unknown;
    earned?: unknown;
    scene?: unknown;
    growthStage?: unknown;
  };
  const earned: Partial<Record<EarnedOutfitId, string>> = {};
  if (record.earned && typeof record.earned === "object" && !Array.isArray(record.earned)) {
    for (const [key, value] of Object.entries(record.earned as Record<string, unknown>)) {
      if (!keepEarned(key, value)) continue;
      if (isSeasonalOutfit(key) || isSecretOutfitId(key) || isHolidayOutfitId(key)) earned[key] = value;
    }
  }
  return {
    equipped: parseEquipped(record.equipped),
    earned,
    scene: parseSceneChoice(record.scene) ?? "auto",
    growthStage: parseGrowthStage(record.growthStage) ?? GROWTH_STAGE_START,
  };
}

export function mergeWardrobe(json: unknown, next: WardrobePrefs): Record<string, unknown> {
  const base =
    json && typeof json === "object" && !Array.isArray(json)
      ? { ...(json as Record<string, unknown>) }
      : {};
  const prevRaw = wardrobeRecord(base.wardrobe);
  const prev = readWardrobe(base);
  const clean = readWardrobe({ wardrobe: next });
  const scene = next.scene ?? prev.scene;
  const growthStage = next.growthStage ?? prev.growthStage;
  const wardrobe: Record<string, unknown> = {};
  if (prevRaw) {
    for (const [key, value] of Object.entries(prevRaw)) {
      if (key === "equipped" || key === "earned" || key === "scene" || key === "growthStage") continue;
      wardrobe[key] = value;
    }
  }
  wardrobe.equipped = clean.equipped;
  wardrobe.earned = { ...clean.earned };
  if (scene !== "auto") wardrobe.scene = scene;
  if (growthStage !== GROWTH_STAGE_START) wardrobe.growthStage = growthStage;
  base.wardrobe = wardrobe;
  return base;
}

function wardrobeRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export function parseStoredJson(value: unknown): unknown {
  if (typeof value !== "string") return value ?? null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}
