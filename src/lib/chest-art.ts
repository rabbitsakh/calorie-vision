/**
 * Пути артов сундука и перевод редкостей в единый id: common | rare | epic | gold.
 * Неизвестное читается как rare, как publicRarity().
 */

import { collectionItem } from "@/lib/collection-sets";

export const ART_RARITIES = ["common", "rare", "epic", "gold"] as const;
export type ArtRarity = (typeof ART_RARITIES)[number];

export const CHEST_LAYERS = [
  "closed",
  "ready",
  "open",
  "body",
  "lid-closed",
  "lid-open",
  "glow",
  "loot",
] as const;
export type ChestLayer = (typeof CHEST_LAYERS)[number];

/** Пять слоёв, которые крутятся в сцене открытия. */
export const CHEST_SCENE_LAYERS = ["body", "lid-closed", "lid-open", "glow", "loot"] as const;

export type RarityToken = {
  accent: string;
  glow: string;
  ink: string;
  border: string;
  label: string;
};

export const RARITY_TOKENS: Record<ArtRarity, RarityToken> = {
  common: { accent: "#d9a05f", glow: "#f0c48a", ink: "#7a4a1c", border: "#7a4a1c", label: "Обычный" },
  rare: { accent: "#35c2ad", glow: "#9ae8d8", ink: "#085e57", border: "#0b7a72", label: "Редкий" },
  epic: { accent: "#f4806a", glow: "#ffb0a0", ink: "#9a2f17", border: "#9a2f17", label: "Эпический" },
  gold: { accent: "#ffcb55", glow: "#ffe09a", ink: "#7a4a00", border: "#7a4a00", label: "Легендарный" },
};

/** gold = legendary = festive. Всё прочее неизвестное → rare. */
export function artRarity(raw: string): ArtRarity {
  if (raw === "common" || raw === "rare" || raw === "epic" || raw === "gold") return raw;
  if (raw === "legendary" || raw === "festive") return "gold";
  return "rare";
}

export function chestArtPath(rarity: ArtRarity, layer: ChestLayer): string {
  return `/chests/${rarity}/${layer}.svg`;
}

export function chestBgPath(kind: "open" | "rays" | "floor" | "card", rarity: ArtRarity): string {
  return `/chests/bg/${kind}-${rarity}.svg`;
}

export function chestBadgePath(name: string): string {
  return `/chests/badges/${name}.svg`;
}

export function sleepChestPath(): string {
  return "/chests/sleep/closed.svg";
}

/** Путь или null, если ключа нет среди COLLECTION_ITEMS. */
export function itemArtPath(key: string): string | null {
  if (!collectionItem(key)) return null;
  return `/chests/items/${key}.svg`;
}
