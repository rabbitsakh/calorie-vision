"use client";

import { useEffect } from "react";
import { animationIsInfinite } from "@/lib/infinite-motion";

function styleIsInfinite(style: CSSStyleDeclaration): boolean {
  if (!style.animationName || style.animationName === "none") return false;
  return animationIsInfinite(style.animationIterationCount);
}

/**
 * Бесконечные анимации крутятся только в видимой области
 * и встают на паузу, когда вкладка скрыта.
 */
export function InfiniteMotionGate() {
  useEffect(() => {
    const root = document.documentElement;
    const applyHidden = () => {
      root.dataset.docHidden = document.hidden ? "1" : "0";
    };
    applyHidden();
    document.addEventListener("visibilitychange", applyHidden);

    const observed = new WeakSet<Element>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          entry.target.classList.toggle("cv-infinite-inview", entry.isIntersecting);
        }
      },
      { rootMargin: "120px" },
    );

    const mark = (el: Element) => {
      if (observed.has(el)) return;
      const self = styleIsInfinite(getComputedStyle(el));
      const before = styleIsInfinite(getComputedStyle(el, "::before"));
      const after = styleIsInfinite(getComputedStyle(el, "::after"));
      if (!self && !before && !after) return;
      observed.add(el);
      el.classList.add("cv-infinite");
      io.observe(el);
    };

    const scan = (node: ParentNode) => {
      if (node instanceof Element) mark(node);
      if ("querySelectorAll" in node) {
        node.querySelectorAll("*").forEach((el) => mark(el));
      }
    };

    scan(document.body);
    let queued = false;
    const pending: Element[] = [];
    const flush = () => {
      queued = false;
      const batch = pending.splice(0, pending.length);
      for (const el of batch) scan(el);
    };
    const mo = new MutationObserver((records) => {
      for (const record of records) {
        record.addedNodes.forEach((node) => {
          if (node instanceof Element) pending.push(node);
        });
      }
      if (!queued && pending.length) {
        queued = true;
        window.requestAnimationFrame(flush);
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      document.removeEventListener("visibilitychange", applyHidden);
      delete root.dataset.docHidden;
      io.disconnect();
      mo.disconnect();
    };
  }, []);

  return null;
}
