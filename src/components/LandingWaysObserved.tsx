"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { METRIKA_GOALS, trackMetrikaGoal } from "@/lib/yandex-metrika";

/** Секция способов записи: один раз шлёт цель, когда блок попал в экран. */
export function LandingWaysObserved({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const sent = useRef(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (sent.current) return;
        if (!entries.some((entry) => entry.isIntersecting)) return;
        sent.current = true;
        trackMetrikaGoal(METRIKA_GOALS.landingScrollFeatures);
        observer.disconnect();
      },
      { threshold: 0.3 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <section id="ways" ref={ref} className="lb-section">
      {children}
    </section>
  );
}
