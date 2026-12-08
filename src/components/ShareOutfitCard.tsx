"use client";

import { useState } from "react";
import { mascotArtUrl } from "@/lib/mascot-art";
import type { GrowthStage } from "@/lib/mascot-growth";
import type { HolidayOutfitId, MascotOutfitId } from "@/lib/mascot-skin";
import { withBasePath } from "@/lib/paths";
import { paletteFromStyle, shareFontFromStyle, shareOutfitPng } from "@/lib/share-outfit";

type ShareOutfitButtonProps = {
  outfitId: MascotOutfitId | HolidayOutfitId;
  title: string;
  stage?: GrowthStage;
  className?: string;
};

async function loadReferralCode(): Promise<string | null> {
  try {
    const response = await fetch(withBasePath("/api/account"), { cache: "no-store" });
    if (!response.ok) return null;
    const data = (await response.json()) as { referralCode?: string };
    const code = data.referralCode?.trim();
    return code || null;
  } catch {
    return null;
  }
}

/** Кнопка открытки. В тихом режиме тост не рисуется, сама кнопка в гардеробе остаётся. */
export function ShareOutfitButton({ outfitId, title, stage = "fit1", className = "" }: ShareOutfitButtonProps) {
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  async function share() {
    if (busy) return;
    setBusy(true);
    setHint(null);
    try {
      const style = getComputedStyle(document.documentElement);
      const palette = paletteFromStyle(style);
      if (!palette) {
        setHint("Не удалось поделиться");
        return;
      }
      const result = await shareOutfitPng({
        outfitId,
        title,
        imageUrl: withBasePath(mascotArtUrl("idle", outfitId, stage)),
        referralCode: await loadReferralCode(),
        palette,
        fontFamily: shareFontFromStyle(style, getComputedStyle(document.body).fontFamily || "sans-serif"),
      });
      if (result === "cancelled") return;
      if (result === "failed") {
        setHint("Не удалось поделиться");
        return;
      }
      setHint(result === "shared" ? "Отправлено" : "Картинка скачана");
    } catch {
      setHint("Не удалось поделиться");
    } finally {
      setBusy(false);
      window.setTimeout(() => setHint(null), 2500);
    }
  }

  const label = busy ? "Готовим…" : (hint ?? "Поделиться");

  return (
    <span className={`cv-share-outfit-wrap ${className}`.trim()}>
      <button
        type="button"
        className="ds-btn ds-btn--secondary cv-share-outfit"
        disabled={busy}
        aria-label={`Поделиться нарядом ${title}`}
        onClick={() => void share()}
      >
        {label}
      </button>
      <span className="sr-only" aria-live="polite">
        {hint ?? ""}
      </span>
    </span>
  );
}
