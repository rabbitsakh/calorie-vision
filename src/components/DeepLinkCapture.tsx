"use client";

import { useEffect } from "react";
import { capturePageDeepLink } from "@/lib/deep-links";

/** Запоминает ярлык до входа и убирает query. Слушателей еды и воды не требует. */
export function DeepLinkCapture() {
  useEffect(() => {
    const next = capturePageDeepLink(window.location.href);
    if (!next) return;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (next === current) return;
    window.history.replaceState(window.history.state, "", next);
  }, []);
  return null;
}
