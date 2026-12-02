"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { LeafChestStrip } from "@/components/LeafChestStrip";
import { ChestCeremony } from "@/components/chests/ChestCeremony";
import type { ArtRarity } from "@/lib/chest-art";
import type { CeremonyPhase } from "@/lib/chest-ceremony-timeline";
import { LEAF_FINE_PRINT, type LeafPublic, type LeafRarity } from "@/lib/leaf-chest";

const RARITIES: ArtRarity[] = ["common", "rare", "epic", "gold"];

export function ChestsPreview() {
  const params = useSearchParams();
  const view = params.get("view") ?? "ceremony";
  const rarity = RARITIES.includes(params.get("rarity") as ArtRarity) ? (params.get("rarity") as ArtRarity) : "rare";
  const phase = (params.get("phase") ?? "ask") as CeremonyPhase | "ask" | "play";
  const motion = params.get("motion") === "reduce" ? "reduce" : "full";
  const kind = params.get("kind") ?? "sticker";
  const theme = params.get("theme") === "dark" ? "dark" : "light";

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  if (view === "dock") {
    const filled = Math.min(3, Math.max(0, Number(params.get("filled") ?? "3")));
    return (
      <div className="home-pair" style={{ maxWidth: 390, padding: 12 }}>
        <LeafChestStrip
          selectedDate="2026-12-02"
          today="2026-12-02"
          refreshKey={0}
          fixture={dockFixture(filled, filled >= 3 ? rarity : filled === 2 ? "rare" : "common")}
        />
        <div />
      </div>
    );
  }

  const reward =
    kind === "dust"
      ? { key: "fruit_apple", title: "Яблоко", description: "Первый плод набора", rarityLabel: "Обычный" }
      : kind === "set"
        ? { key: "fruit_orchard", title: "Сад", description: "Эпический плод набора", rarityLabel: "Эпический" }
        : { key: "sticker_sprout", title: "Росток", description: "Тихое начало дня", rarityLabel: "Обычный" };

  return (
    <ChestCeremony
      rarity={rarity}
      reward={reward}
      dust={kind === "dust" ? { setTitle: "Фрукты", amount: 3 } : null}
      setCompleted={kind === "set" ? { setTitle: "Фрукты", rewardTitle: "Сад собран" } : null}
      onClose={() => {}}
      previewMotion={motion}
      previewPhase={phase}
      previewRevealed={phase === "card"}
    />
  );
}

function dockFixture(filled: number, rarity: ArtRarity): LeafPublic {
  const on = { state: "on" as const, label: "" };
  const empty = { state: "empty" as const, label: "" };
  const slots = [0, 1, 2].map((index) => (index < filled ? on : empty));
  const ready = filled >= 3;
  return {
    line: ready ? "Три дня есть. Можно открывать." : filled === 0 ? "Пока пусто. Завтрак или зал — и первый листок." : "Ещё один день — и сундук твой.",
    sheetHint: ready ? "Сундук твой. Откроем?" : "Ещё один день.",
    finePrint: LEAF_FINE_PRINT,
    filled,
    ready,
    readyCount: ready ? 1 : 0,
    rarity: ready ? (rarity as LeafRarity) : null,
    rarityLabel: ready ? rarity : null,
    chestLook: rarity as LeafRarity,
    slots,
    spareLeaf: false,
    canSpendSpare: false,
    pendingNote: null,
  };
}
