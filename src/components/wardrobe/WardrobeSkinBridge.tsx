"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { isGamificationQuiet } from "@/lib/gamification-quiet";
import { MascotSkinProvider } from "@/lib/mascot-skin-context";
import type { WardrobeEquipped } from "@/lib/mascot-outfits";
import { withBasePath } from "@/lib/paths";
import {
  hasPendingWardrobeEquip,
  readCachedEquipped,
  readWardrobeToastDay,
  syncWardrobe,
  wardrobeCheckDue,
  WARDROBE_SYNC_EVENT,
  writeWardrobeToastDay,
} from "@/lib/wardrobe-client";
import type { WardrobeView } from "@/lib/wardrobe-eligibility";

function todayStamp(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function toastCopy(view: WardrobeView): { href: string; text: string } | null {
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
    };
  }
  return { href: withBasePath("/wardrobe"), text: `Новые наряды: ${fresh.length}` };
}

/**
 * Надетый наряд на всех экранах приложения.
 * Лендинг и /try сюда не входят: у них нет пользователя.
 */
export function WardrobeSkinBridge({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [equipped, setEquipped] = useState<WardrobeEquipped>("auto");
  const [toast, setToast] = useState<{ href: string; text: string } | null>(null);

  useLayoutEffect(() => {
    setEquipped(readCachedEquipped());
  }, []);

  useEffect(() => {
    const apply = () => setEquipped(readCachedEquipped());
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

  const skinOverride = equipped === "auto" ? null : equipped;

  return (
    <MascotSkinProvider skinOverride={skinOverride}>
      {children}
      {toast && !pathname.startsWith("/wardrobe") ? (
        <div className="cv-wardrobe-toast">
          <Link href={toast.href} onClick={() => setToast(null)}>
            {toast.text}
          </Link>
        </div>
      ) : null}
    </MascotSkinProvider>
  );
}
