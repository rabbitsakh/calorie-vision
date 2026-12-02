"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { subscribeCalm } from "@/components/use-calm-prefs";
import { deepLinkNavigation, peekPendingDeepLink, takePendingDeepLink } from "@/lib/deep-links";
import { absorbWidgetWaterQueue, notifyHomeWidget } from "@/lib/home-widget-client";
import { FOOD_SAVED_EVENT, openFoodAdd } from "@/lib/open-food-camera";
import { requestOpenWaterQuick, WATER_LOGGED_EVENT } from "@/lib/open-water-quick";
import { flushOutbox } from "@/lib/outbox/flush";
import { withBasePath } from "@/lib/paths";
import { RATION_DAY_CACHE_UPDATED_EVENT } from "@/lib/ration-day-cache-optimistic";
import { WARDROBE_SYNC_EVENT } from "@/lib/wardrobe-client";

/** Ярлык после входа и снимок виджета. В разметку ничего не добавляет. */
export function ShortcutWidgetHost() {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const { status } = useSession();

  useEffect(() => {
    if (status !== "authenticated") return;
    const timer = window.setTimeout(() => {
      const link = peekPendingDeepLink();
      if (!link) return;
      const step = deepLinkNavigation(link, window.location.pathname);
      if (step.type === "navigate") {
        if (step.href.includes("new=1")) takePendingDeepLink();
        router.replace(withBasePath(step.href));
        return;
      }
      takePendingDeepLink();
      if (step.type === "photo") {
        openFoodAdd({
          mode: "photo",
          openCamera: true,
          ...(step.mealType ? { mealType: step.mealType } : {}),
        });
        return;
      }
      requestOpenWaterQuick({ ml: step.ml, commit: true });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [pathname, router, status]);

  useEffect(() => {
    let timer = 0;
    const refresh = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => notifyHomeWidget(), 200);
    };
    const pullWater = () => {
      const added = absorbWidgetWaterQueue();
      if (added > 0) void flushOutbox();
    };
    refresh();
    pullWater();
    const onShow = () => {
      if (document.visibilityState === "hidden") return;
      refresh();
      pullWater();
    };
    window.addEventListener(FOOD_SAVED_EVENT, refresh);
    window.addEventListener(WATER_LOGGED_EVENT, refresh);
    window.addEventListener(WARDROBE_SYNC_EVENT, refresh);
    window.addEventListener(RATION_DAY_CACHE_UPDATED_EVENT, refresh);
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("online", onShow);
    const unsubscribe = subscribeCalm(refresh);
    const observer = new MutationObserver(refresh);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "class"],
    });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(FOOD_SAVED_EVENT, refresh);
      window.removeEventListener(WATER_LOGGED_EVENT, refresh);
      window.removeEventListener(WARDROBE_SYNC_EVENT, refresh);
      window.removeEventListener(RATION_DAY_CACHE_UPDATED_EVENT, refresh);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("online", onShow);
      unsubscribe();
      observer.disconnect();
    };
  }, []);

  return null;
}
