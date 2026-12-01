"use client";

import { useEffect, useMemo, useRef, useState, type TouchEvent } from "react";
import { DayCalendar } from "@/components/DayCalendar";
import { useOptionalRationDay } from "@/components/RationDayProvider";
import { formatDateWords, mondayOfWeek, shiftDateKey, weekdayShort } from "@/lib/dates";
import {
  calorieShareRatio,
  caloriesByDate,
  dayRingDash,
  dayRingStroke,
  dayRingTone,
  trailingDayKeys,
  type DayCalorie,
} from "@/lib/juicy-diary";
import { withBasePath } from "@/lib/paths";

type DateNavBarProps = {
  date: string;
  today: string;
  onDateChange: (date: string) => void;
  refreshKey?: number;
  /** Готовые калории семи дней. Если переданы — дополнительный запрос не нужен. */
  dayCalories?: DayCalorie[];
  calorieTarget?: number | null;
};

type WeekSlice = {
  days: DayCalorie[];
  calorieTarget: number | null;
};

const weekCache = new Map<string, WeekSlice>();

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg aria-hidden className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25">
      {dir === "left" ? (
        <path d="M15 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}

function DayShareRing({ ratio }: { ratio: number }) {
  const size = 34;
  const stroke = 4;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const tone = dayRingTone(ratio);
  const dash = dayRingDash(ratio, circumference);
  return (
      <svg className="d3-day-ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--border-hairline)"
          strokeWidth={stroke}
        />
        {tone === "empty" ? null : (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={dayRingStroke(tone)}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${dash} ${circumference}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </svg>
  );
}

async function loadWeek(monday: string, today: string): Promise<WeekSlice | null> {
  const cached = weekCache.get(monday);
  if (cached) return cached;
  const resp = await fetch(withBasePath(`/api/ration-day?date=${monday}&today=${today}`), {
    cache: "no-store",
  });
  if (!resp.ok) return null;
  const json = (await resp.json()) as {
    week?: { days?: DayCalorie[]; calorieTarget?: number | null };
  };
  const slice: WeekSlice = {
    days: json.week?.days ?? [],
    calorieTarget: json.week?.calorieTarget ?? null,
  };
  weekCache.set(monday, slice);
  return slice;
}

export function DateNavBar({
  date,
  today,
  onDateChange,
  refreshKey,
  dayCalories,
  calorieTarget = null,
}: DateNavBarProps) {
  const ration = useOptionalRationDay();
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const [fetched, setFetched] = useState<DayCalorie[]>([]);
  const [fetchedTarget, setFetchedTarget] = useState<number | null>(null);
  const weekDays = trailingDayKeys(date);

  useEffect(() => {
    if (refreshKey) weekCache.clear();
  }, [refreshKey]);

  useEffect(() => {
    if (!open) return;
    function handleClick(event: MouseEvent) {
      if (dialogRef.current && !dialogRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  useEffect(() => {
    if (dayCalories) return;
    const provider =
      ration?.data && ration.data.date === date ? ration.data.week.days : [];
    const providerTarget =
      ration?.data && ration.data.date === date ? ration.data.week.calorieTarget : null;
    const known = caloriesByDate([provider]);
    const days = trailingDayKeys(date);
    const missing = [...new Set(days.map((day) => mondayOfWeek(day)))].filter((monday) =>
      days.some((day) => mondayOfWeek(day) === monday && !known.has(day)),
    );
    if (missing.length === 0) {
      setFetched(provider);
      setFetchedTarget(providerTarget);
      return;
    }
    let cancelled = false;
    void (async () => {
      const batches: DayCalorie[][] = [provider];
      let target = providerTarget;
      for (const monday of missing) {
        try {
          const slice = await loadWeek(monday, today);
          if (!slice) continue;
          batches.push(slice.days);
          if (slice.calorieTarget != null) target = slice.calorieTarget;
        } catch {
          // День всё равно выбирается, кольцо останется пустым.
        }
      }
      if (cancelled) return;
      setFetched(batches.flat());
      setFetchedTarget(target);
    })();
    return () => {
      cancelled = true;
    };
  }, [date, today, dayCalories, ration?.data, refreshKey]);

  const calorieMap = useMemo(
    () => caloriesByDate([dayCalories ?? fetched]),
    [dayCalories, fetched],
  );
  const target = dayCalories ? calorieTarget : fetchedTarget;

  function pickDate(next: string) {
    onDateChange(next);
    setOpen(false);
  }

  const canGoForward = date < today;
  const isToday = date === today;
  const dateLabel = isToday ? `Сегодня · ${formatDateWords(date)}` : formatDateWords(date);

  function onTouchStart(event: TouchEvent) {
    const touch = event.changedTouches[0];
    if (!touch) return;
    touchStartX.current = touch.clientX;
    touchStartY.current = touch.clientY;
  }

  function onTouchEnd(event: TouchEvent) {
    const startX = touchStartX.current;
    const startY = touchStartY.current;
    touchStartX.current = null;
    touchStartY.current = null;
    const touch = event.changedTouches[0];
    if (startX == null || startY == null || !touch) return;
    const dx = touch.clientX - startX;
    const dy = touch.clientY - startY;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
    if (dx > 0) {
      onDateChange(shiftDateKey(date, -1));
    } else if (canGoForward) {
      onDateChange(shiftDateKey(date, 1));
    }
  }

  return (
    <div className="relative touch-pan-y" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
          aria-label="Предыдущий день"
          onClick={() => onDateChange(shiftDateKey(date, -1))}
        >
          <Chevron dir="left" />
        </button>

        <button
          type="button"
          className="min-h-11 min-w-0 flex-1 rounded-lg px-1 py-1 text-center hover:bg-[var(--card)]"
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label={`${dateLabel}, открыть календарь`}
          onClick={() => setOpen((value) => !value)}
        >
          <span className="inline-flex max-w-full items-center justify-center gap-1.5">
            <span className="truncate font-display text-[0.95rem] font-semibold leading-tight tracking-tight text-[var(--foreground)]">
              {dateLabel}
            </span>
            <svg
              aria-hidden
              className={`h-3.5 w-3.5 shrink-0 text-[var(--muted)] ${open ? "rotate-180" : ""}`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.25"
            >
              <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </button>

        <button
          type="button"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)] disabled:opacity-30"
          aria-label="Следующий день"
          disabled={!canGoForward}
          onClick={() => canGoForward && onDateChange(shiftDateKey(date, 1))}
        >
          <Chevron dir="right" />
        </button>

        {!isToday ? (
          <button
            type="button"
            className="ml-0.5 min-h-11 shrink-0 rounded-full px-2.5 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--card)]"
            onClick={() => pickDate(today)}
          >
            Сегодня
          </button>
        ) : null}
      </div>

      <div className="d3-week" data-testid="week-rings">
        {weekDays.map((day) => {
          const future = day > today;
          const selected = day === date;
          const ratio = calorieShareRatio(calorieMap.get(day) ?? 0, target);
          const dayNumber = Number(day.slice(-2));
          return (
            <button
              key={day}
              type="button"
              disabled={future}
              onClick={() => pickDate(day)}
              className={`d3-week-day${selected ? " is-selected" : ""}`}
              aria-current={selected ? "date" : undefined}
              aria-label={`${weekdayShort(day)} ${dayNumber}${selected ? ", выбран" : ""}`}
            >
              <span className="ds-meta">{weekdayShort(day)}</span>
              <span className="d3-day-ring-wrap">
                <DayShareRing ratio={ratio} />
                <span className="d3-day-ring-num">{dayNumber}</span>
              </span>
            </button>
          );
        })}
      </div>

      {open ? (
        <div
          ref={dialogRef}
          className="cv-menu absolute left-0 right-0 z-20 mt-2 rounded-2xl border border-[rgba(13,115,119,0.14)] p-3 shadow-[var(--shadow-card)]"
          role="dialog"
          aria-label="Календарь"
        >
          <DayCalendar selectedDate={date} onSelect={pickDate} refreshKey={refreshKey} />
        </div>
      ) : null}
    </div>
  );
}
