import type { ReactNode } from "react";
import { artRarity, chestBadgePath, RARITY_TOKENS } from "@/lib/chest-art";
import { withBasePath } from "@/lib/paths";

export function RarityFrame({
  rarity,
  size = 88,
  artSize = 56,
  children,
}: {
  rarity: string;
  size?: number;
  artSize?: number;
  children: ReactNode;
}) {
  const art = artRarity(rarity);
  return (
    <span className="cv-chest-frame" style={{ width: size, height: size }}>
      <img
        src={withBasePath(chestBadgePath(`frame-${art}`))}
        width={size}
        height={size}
        alt=""
        aria-hidden
        decoding="async"
      />
      <span className="cv-chest-frame-art" style={{ width: artSize, height: artSize }}>
        {children}
      </span>
    </span>
  );
}

export function RarityChip({ rarity }: { rarity: string }) {
  const art = artRarity(rarity);
  return <span className={`cv-chest-chip cv-chest-chip--${art}`}>{RARITY_TOKENS[art].label}</span>;
}
