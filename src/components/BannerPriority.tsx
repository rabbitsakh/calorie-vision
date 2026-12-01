"use client";

import { useCallback, useContext, useLayoutEffect, useMemo, useState, createContext, type ReactNode } from "react";
import { pickBanner, type BannerId } from "@/lib/banner-priority";

type BannerClaims = Partial<Record<BannerId, boolean>>;

type BannerQueueValue = {
  winner: BannerId | null;
  setClaim: (id: BannerId, active: boolean) => void;
};

const BannerQueueContext = createContext<BannerQueueValue | null>(null);

export function BannerPriorityProvider({ children }: { children: ReactNode }) {
  const [claims, setClaims] = useState<BannerClaims>({});
  const setClaim = useCallback((id: BannerId, active: boolean) => {
    setClaims((prev) => (prev[id] === active ? prev : { ...prev, [id]: active }));
  }, []);
  const winner = useMemo(() => pickBanner(claims), [claims]);
  const value = useMemo(() => ({ winner, setClaim }), [winner, setClaim]);
  return <BannerQueueContext.Provider value={value}>{children}</BannerQueueContext.Provider>;
}

export function useBannerWinner(): BannerId | null {
  const queue = useContext(BannerQueueContext);
  return queue?.winner ?? null;
}

/** Баннер рисуется, только если он первый среди тех, кому есть что сказать. */
export function useBannerSlot(id: BannerId, active: boolean): boolean {
  const queue = useContext(BannerQueueContext);
  useLayoutEffect(() => {
    if (!queue) return;
    queue.setClaim(id, active);
    return () => queue.setClaim(id, false);
  }, [queue, id, active]);
  if (!queue) return active;
  return active && queue.winner === id;
}
