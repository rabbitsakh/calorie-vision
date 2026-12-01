"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { chooseIdleMotion, isReducedMotion, subscribeChestCeremony } from "@/lib/motion-budget";

const TODAY_PATHS = new Set(["/ration", "/dev/today-zones-preview", "/dev/today-hero-preview"]);

/** На «Сегодня» в простое крутится либо маскот, либо сундук. */
export function MotionBudgetHost() {
  const pathname = usePathname();

  useEffect(() => {
    const root = document.documentElement;
    if (!TODAY_PATHS.has(pathname)) {
      delete root.dataset.motion;
      return;
    }
    let ceremony = false;
    const apply = () => {
      const slot = chooseIdleMotion({
        reduced: isReducedMotion(),
        mascotOnScreen: Boolean(document.querySelector(".moment-mascot")),
        chestCeremony: ceremony,
      });
      root.dataset.motion = slot;
    };
    apply();
    const stop = subscribeChestCeremony((on) => {
      ceremony = on;
      apply();
    });
    const observer = new MutationObserver(apply);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
      childList: true,
      subtree: true,
    });
    return () => {
      stop();
      observer.disconnect();
      delete root.dataset.motion;
    };
  }, [pathname]);

  return null;
}
