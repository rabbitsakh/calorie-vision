/**
 * Гардероб лежит в User.uiPrefsJson.wardrobe.
 * Чужие ключи (тема, вибрация, вода, тихий режим и то, что добавит другая волна) не трогаем.
 * Наряды в UserReward не пишем: те строки меняют шанс сундука и счётчик коллекции.
 */

import {
  isSeasonalOutfit,
  type WardrobeEquipped,
} from "@/lib/mascot-outfits";
import { isMascotOutfitId, type MascotOutfitId } from "@/lib/mascot-skin";

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

export type WardrobePrefs = {
  equipped: WardrobeEquipped;
  earned: Partial<Record<MascotOutfitId, string>>;
};

export function parseEquipped(value: unknown): WardrobeEquipped {
  if (value === "auto" || value === "default") return value;
  if (typeof value === "string" && isMascotOutfitId(value)) return value;
  return "auto";
}

function emptyPrefs(): WardrobePrefs {
  return { equipped: "auto", earned: {} };
}

/** Мусор (строка, массив, чужой id) становится пустым гардеробом. */
export function readWardrobe(json: unknown): WardrobePrefs {
  if (!json || typeof json !== "object" || Array.isArray(json)) return emptyPrefs();
  const raw = (json as { wardrobe?: unknown }).wardrobe;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return emptyPrefs();
  const record = raw as { equipped?: unknown; earned?: unknown };
  const earned: Partial<Record<MascotOutfitId, string>> = {};
  if (record.earned && typeof record.earned === "object" && !Array.isArray(record.earned)) {
    for (const [key, value] of Object.entries(record.earned as Record<string, unknown>)) {
      if (!isSeasonalOutfit(key)) continue;
      if (typeof value !== "string" || !DATE_KEY.test(value)) continue;
      earned[key] = value;
    }
  }
  return { equipped: parseEquipped(record.equipped), earned };
}

export function mergeWardrobe(json: unknown, next: WardrobePrefs): Record<string, unknown> {
  const base =
    json && typeof json === "object" && !Array.isArray(json)
      ? { ...(json as Record<string, unknown>) }
      : {};
  const clean = readWardrobe({ wardrobe: next });
  base.wardrobe = { equipped: clean.equipped, earned: { ...clean.earned } };
  return base;
}

export function parseStoredJson(value: unknown): unknown {
  if (typeof value !== "string") return value ?? null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}
