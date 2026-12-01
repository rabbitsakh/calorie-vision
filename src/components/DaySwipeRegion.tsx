"use client";

import { useEffect, useRef, useState, type ReactNode, type TouchEvent } from "react";
import { shiftDateKey } from "@/lib/dates";
import {
  DAY_SWIPE_HINT_KEY,
  parseDaySwipeHint,
  shouldShowDaySwipeHint,
  withUsageDay,
  type DaySwipeHintState,
} from "@/lib/day-swipe-hint";

type DaySwipeRegionProps = {
  date: string;
  today: string;
  onDateChange: (next: string) => void;
  className?: string;
  children: ReactNode;
  /** Превью: удержать край соседнего дня или показать текст. */
  hintPreview?: "peek" | "text" | null;
};

function readHint(): DaySwipeHintState {
  if (typeof window === "undefined") return { days: [], seen: false };
  try {
    return parseDaySwipeHint(JSON.parse(window.localStorage.getItem(DAY_SWIPE_HINT_KEY) ?? "null"));
  } catch {
    return { days: [], seen: false };
  }
}

function writeHint(state: DaySwipeHintState) {
  try {
    window.localStorage.setItem(DAY_SWIPE_HINT_KEY, JSON.stringify(state));
  } catch {
    // private mode
  }
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Horizontal swipe across the day scene / meal feed (Wave E).
 * Ignores mostly-vertical gestures so the diary still scrolls.
 */
export function DaySwipeRegion({
  date,
  today,
  onDateChange,
  className,
  children,
  hintPreview = null,
}: DaySwipeRegionProps) {
  const startX = useRef<number | null>(null);
  const startY = useRef<number | null>(null);
  const [hint, setHint] = useState<"peek" | "text" | null>(hintPreview);

  useEffect(() => {
    if (hintPreview) {
      setHint(hintPreview);
      return;
    }
    const next = withUsageDay(readHint(), today);
    writeHint(next);
    if (!shouldShowDaySwipeHint(next)) return;
    const mode = prefersReducedMotion() ? "text" : "peek";
    setHint(mode);
    writeHint({ ...next, seen: true });
  }, [hintPreview, today]);

  function onTouchStart(event: TouchEvent) {
    const touch = event.changedTouches[0];
    if (!touch) return;
    startX.current = touch.clientX;
    startY.current = touch.clientY;
  }

  function onTouchEnd(event: TouchEvent) {
    const x0 = startX.current;
    const y0 = startY.current;
    startX.current = null;
    startY.current = null;
    const touch = event.changedTouches[0];
    if (x0 == null || y0 == null || !touch) return;
    const dx = touch.clientX - x0;
    const dy = touch.clientY - y0;
    if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.35) return;
    if (dx > 0) {
      onDateChange(shiftDateKey(date, -1));
      return;
    }
    if (date < today) {
      onDateChange(shiftDateKey(date, 1));
    }
  }

  const neighbor = shiftDateKey(date, -1).slice(8);

  return (
    <div className="day-swipe-clip" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {hint === "text" ? (
        <p className="day-swipe-hint-text" role="status">
          Дни листаются свайпом
        </p>
      ) : null}
      {hint === "peek" ? (
        <div className="day-swipe-neighbor" aria-hidden="true">
          <span>{neighbor}</span>
        </div>
      ) : null}
      <div
        className={`day-swipe-sheet ${className ?? ""}${hint === "peek" ? " is-peeking" : ""}${hintPreview === "peek" ? " is-held" : ""}`.trim()}
        onAnimationEnd={() => {
          if (hintPreview) return;
          setHint(null);
        }}
      >
        {children}
      </div>
    </div>
  );
}
