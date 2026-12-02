"use client";

import { useEffect } from "react";
import {
  CHEST_SCENE_LAYERS,
  type ArtRarity,
  type ChestLayer,
  chestArtPath,
  chestBgPath,
} from "@/lib/chest-art";
import { withBasePath } from "@/lib/paths";

const STACK: ChestLayer[] = ["glow", "lid-open", "loot", "body", "lid-closed", "closed", "ready", "open"];

function ArtImg({ rarity, layer }: { rarity: ArtRarity; layer: ChestLayer }) {
  return (
    <img
      className={`cv-chest-layer cv-chest-layer--${layer}`}
      src={withBasePath(chestArtPath(rarity, layer))}
      width={240}
      height={220}
      alt=""
      aria-hidden
      decoding="async"
    />
  );
}

/** Пять слоёв сцены плюс закрытый, готовый и цельный открытый. */
export function ChestLayers({ rarity }: { rarity: ArtRarity }) {
  useEffect(() => {
    preloadCeremonyArt(rarity);
  }, [rarity]);

  return (
    <div className="cv-chest-layers">
      {STACK.map((layer) => (
        <ArtImg key={layer} rarity={rarity} layer={layer} />
      ))}
    </div>
  );
}

export function preloadCeremonyArt(rarity: ArtRarity) {
  if (typeof Image === "undefined") return;
  const paths = [
    ...CHEST_SCENE_LAYERS.map((layer) => chestArtPath(rarity, layer)),
    chestBgPath("open", rarity),
    chestBgPath("rays", rarity),
    chestBgPath("card", rarity),
    chestArtPath(rarity, "closed"),
    chestArtPath(rarity, "ready"),
    chestArtPath(rarity, "open"),
  ];
  for (const path of paths) {
    const img = new Image();
    img.src = withBasePath(path);
  }
}

export function preloadDockArt(rarity: ArtRarity) {
  if (typeof Image === "undefined") return;
  for (const layer of ["closed", "ready"] as const) {
    const img = new Image();
    img.src = withBasePath(chestArtPath(rarity, layer));
  }
}
