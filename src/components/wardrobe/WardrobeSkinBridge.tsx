"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { ShareOutfitButton } from "@/components/ShareOutfitCard";
import { isGamificationQuiet } from "@/lib/gamification-quiet";
import { MascotSkinProvider } from "@/lib/mascot-skin-context";
import type { WardrobeEquipped } from "@/lib/mascot-outfits";
import { isMascotOutfitId, type MascotOutfitId } from "@/lib/mascot-skin";
import { withBasePath } from "@/lib/paths";
import { displayLookForEquipped, resolveSituationOutfit } from "@/lib/situation-outfit";
import { useSituationSignals } from "@/lib/situation-signals";
import {
  hasPendingWardrobeEquip,
  readCachedEquipped,
  readCachedOwned,
  readWardrobeToastDay,
  syncWardrobe,
  wardrobeCheckDue,
  WARDROBE_SYNC_EVENT,
  writeWardrobeToastDay,
} from "@/lib/wardrobe-client";
import type { WardrobeView } from "@/lib/wardrobe-eligibility";

function sameIds(prev: readonly string[], next: readonly string[]): string[] {
  if (prev.length === next.length && prev.every((id, index) => id === next[index])) {
    return prev as string[];
  }
  return [...next];
}

function todayStamp(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

type WardrobeToast = {
  href: string;
  text: string;
  share: { id: MascotOutfitId; title: string } | null;
};

function toastCopy(view: WardrobeView): WardrobeToast | null {
  if (isGamificationQuiet()) return null;
  const fresh = view.items.filter((item) => item.owned && item.isNew);
  if (fresh.length === 0) return null;
  if (readWardrobeToastDay() === todayStamp()) return null;
  writeWardrobeToastDay(todayStamp());
  if (fresh.length === 1) {
    const item = fresh[0]!;
    return {
      href: withBasePath(`/wardrobe?focus=${item.id}`),
      text: `Новый наряд: ${item.title} · Примерить`,
      share: { id: item.id, title: item.title },
    };
  }
  return { href: withBasePath("/wardrobe"), text: `Новые наряды: ${fresh.length}`, share: null };
}

/**
 * Надетый наряд на всех экранах приложения.
 * Лендинг и /try сюда не входят: у них нет пользователя.
 * Ситуация в «Авто» меняет только показ. equipped не пишем и PUT не шлём.
 */
export function WardrobeSkinBridge({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "";
  const signals = useSituationSignals(pathname);
  const [equipped, setEquipped] = useState<WardrobeEquipped>("auto");
  const [owned, setOwned] = useState<string[]>([]);
  const [toast, setToast] = useState<WardrobeToast | null>(null);

  useLayoutEffect(() => {
    setEquipped(readCachedEquipped());
    setOwned(readCachedOwned());
  }, []);

  useEffect(() => {
    const apply = () => {
      setEquipped(readCachedEquipped());
      setOwned((prev) => sameIds(prev, readCachedOwned()));
    };
    window.addEventListener(WARDROBE_SYNC_EVENT, apply);
    window.addEventListener("storage", apply);
    return () => {
      window.removeEventListener(WARDROBE_SYNC_EVENT, apply);
      window.removeEventListener("storage", apply);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = () => {
      if (document.visibilityState !== "visible") return;
      if (!wardrobeCheckDue() && !hasPendingWardrobeEquip()) return;
      void syncWardrobe().then((result) => {
        if (cancelled || !result.view) return;
        setEquipped(result.view.equipped);
        const ownedIds = result.view.items
          .filter((item) => item.owned && isMascotOutfitId(item.id))
          .map((item) => item.id);
        setOwned((prev) => sameIds(prev, ownedIds));
        if (pathname.startsWith("/wardrobe")) return;
        const next = toastCopy(result.view);
        if (next) setToast(next);
      });
    };
    run();
    const onVisible = () => {
      if (document.visibilityState === "visible") run();
    };
    const onOnline = () => run();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, [pathname]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 8000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const situation =
    equipped === "auto"
      ? resolveSituationOutfit({
          hour: signals.hour,
          pathname: signals.pathname,
          diaryEmpty: signals.diaryEmpty,
          workoutActive: signals.workoutActive,
          owned,
        })
      : null;
  const skinOverride = displayLookForEquipped(equipped, situation);

  return (
    <MascotSkinProvider skinOverride={skinOverride}>
      {children}
      {toast && !pathname.startsWith("/wardrobe") ? (
        <div className="cv-wardrobe-toast">
          <div className="cv-wardrobe-toast-row">
            <Link href={toast.href} onClick={() => setToast(null)}>
              {toast.text}
            </Link>
            {toast.share ? <ShareOutfitButton outfitId={toast.share.id} title={toast.share.title} /> : null}
          </div>
        </div>
      ) : null}
    </MascotSkinProvider>
  );
}
