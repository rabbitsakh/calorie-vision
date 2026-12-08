"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ShareWeekButton } from "@/components/ShareWeekButton";
import { WeekStories } from "@/components/WeekStories";
import { useCalmPrefs } from "@/components/use-calm-prefs";
import { energyAria, energyBand } from "@/lib/energy-display";
import { rainbowFilled, type RainbowMeal } from "@/lib/food-rainbow";
import { resolveWeekRitualWindow, weekRitualCopy } from "@/lib/motivation-voice";
import { withBasePath } from "@/lib/paths";
import { weekStartMonday } from "@/lib/streak-utils";
import {
  buildWeekStories,
  canOpenWeekStories,
  shouldAutoOpenWeekStory,
  visibleWeekSlides,
  weekStorySeenKey,
  type WeekStorySlide,
} from "@/lib/week-stories";
import { hidePanelToday, isPanelHiddenToday, showPanelToday } from "@/lib/panel-visibility";
import { localHour, localWeekday } from "@/lib/push-reminders";
import { useTimezone } from "@/lib/use-timezone";
import { formatWaterLiters } from "@/lib/water-display";

const PANEL_ID = "weekly-report";
const WEEK_STORY_KEY = "cv-week-story";

type WeeklyReportData = {
  weekLabel: string;
  daysLogged: number;
  avgCalories: number;
  avgWaterMl: number;
  avgFiber?: number;
  avgSugar?: number;
  calorieTarget: number | null;
  fiberTarget?: number | null;
  sugarTarget?: number | null;
  insights: string[];
  topFoods: Array<{ dishName: string; count: number }>;
  closestToTarget: { date: string; calories: number; diff: number } | null;
  hardestDay: { date: string; calories: number; diff: number } | null;
};

type WeeklyReportCardProps = {
  endDate: string;
  /** Calendar today — ritual only when viewing the current week day. */
  today?: string;
  /** D4: flat inside plan-week fold (no teal card shell). */
  embedded?: boolean;
  /** Готовые числа для превью. Сеть не дергается. */
  preview?: WeeklyReportData;
};

export function WeeklyReportCard({ endDate, today, embedded = false, preview }: WeeklyReportCardProps) {
  const timezone = useTimezone();
  const { hideNumbers } = useCalmPrefs();
  const [data, setData] = useState<WeeklyReportData | null>(preview ?? null);
  const [hidden, setHidden] = useState(false);
  const [stories, setStories] = useState<WeekStorySlide[] | null>(null);

  useEffect(() => {
    setHidden(isPanelHiddenToday(PANEL_ID, endDate));
  }, [endDate]);

  useEffect(() => {
    if (preview) {
      setData(preview);
      return;
    }
    void (async () => {
      try {
        const resp = await fetch(withBasePath(`/api/weekly-report?end=${endDate}`));
        if (!resp.ok) return;
        setData((await resp.json()) as WeeklyReportData);
      } catch {
        // non-critical
      }
    })();
  }, [endDate, preview]);

  async function loadStories() {
    const weekStart = weekStartMonday(endDate);
    let streak = 0;
    let outfits: Array<{ title: string; earnedAt: string | null }> = [];
    let rainbowCount: number | null = null;
    const [streakResp, wardrobeResp, mealsResp] = await Promise.all([
      fetch(withBasePath(`/api/streak?today=${endDate}`)).catch(() => null),
      fetch(withBasePath("/api/wardrobe")).catch(() => null),
      fetch(withBasePath(`/api/meals?weekEnd=${endDate}`)).catch(() => null),
    ]);
    if (streakResp?.ok) {
      const json = (await streakResp.json()) as { streak?: number };
      streak = Number(json.streak) || 0;
    }
    if (wardrobeResp?.ok) {
      const json = (await wardrobeResp.json()) as {
        items?: Array<{ title?: string; owned?: boolean; earnedAt?: string | null }>;
      };
      outfits = (json.items ?? [])
        .filter((item) => item.owned && item.title)
        .map((item) => ({ title: item.title!, earnedAt: item.earnedAt ?? null }));
    }
    if (mealsResp?.ok) {
      const json = (await mealsResp.json()) as { meals?: RainbowMeal[] };
      rainbowCount = rainbowFilled(json.meals ?? []).length;
    }
    return visibleWeekSlides(
      buildWeekStories({
        weekStart,
        weekEnd: endDate,
        closest: data?.closestToTarget ?? null,
        calorieTarget: data?.calorieTarget ?? null,
        streak,
        avgWaterMl: data?.avgWaterMl ?? 0,
        outfits,
        rainbowCount,
        hideNumbers,
      }),
    );
  }

  function openStories(slides: WeekStorySlide[]) {
    if (!canOpenWeekStories(slides)) return;
    setStories(visibleWeekSlides(slides));
  }

  useEffect(() => {
    if (!data || preview || !today || data.daysLogged < 2) return;
    let seen: string | null = null;
    try {
      seen = localStorage.getItem(WEEK_STORY_KEY);
    } catch {
      seen = WEEK_STORY_KEY;
    }
    if (!shouldAutoOpenWeekStory({ today, endDate, daysLogged: data.daysLogged, seenWeek: seen })) return;
    try {
      localStorage.setItem(WEEK_STORY_KEY, weekStorySeenKey(today));
    } catch {
      // без хранилища автопоказ не повторяем в этой сессии
    }
    void loadStories().then((slides) => openStories(slides));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- открываем один раз на данные недели
  }, [data, endDate, preview, today]);

  const ritual = useMemo(() => {
    if (!data || data.daysLogged === 0) return null;
    // Only when the selected endDate is "today" so browsing old weeks stays neutral.
    if (today && endDate !== today) return null;
    const tz = timezone || "Europe/Moscow";
    const window = resolveWeekRitualWindow(localWeekday(tz), localHour(tz));
    if (!window) return null;
    return weekRitualCopy(window, data.daysLogged);
  }, [data, endDate, today, timezone]);

  if (!data || data.daysLogged === 0) return null;

  if (hidden) {
    return (
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 rounded-2xl border border-dashed border-[var(--accent)]/25 px-4 py-2.5 text-sm text-[var(--accent-ink)] hover:border-[var(--accent)]/40"
        onClick={() => {
          showPanelToday(PANEL_ID, endDate);
          setHidden(false);
        }}
      >
        <span>Недельный отчёт — {data.weekLabel}</span>
        <span className="text-xs">Показать</span>
      </button>
    );
  }

  return (
    <div
      data-testid="weekly-report"
      className={
        embedded
          ? "px-1 py-1"
          : "rounded-[var(--radius-card)] bg-[var(--card)] p-4 shadow-[var(--shadow-card)]"
      }
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          {embedded ? null : (
            <p className="text-xs font-medium uppercase tracking-wide text-[var(--accent-ink)]">
              {ritual ? ritual.title : "Недельный отчёт"}
            </p>
          )}
          <p className={`font-semibold ${embedded ? "text-[var(--foreground)]" : "text-[var(--accent-ink)]"}`}>
            {data.weekLabel}
          </p>
          {ritual ? (
            <p
              className={`mt-1 text-sm leading-snug ${
                embedded ? "text-[var(--muted-strong)]" : "text-[var(--accent-ink)]/85"
              }`}
            >
              {ritual.body}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center">
          {data.daysLogged >= 2 ? (
            <button
              type="button"
              className="btn btn-secondary min-h-11 px-3 text-xs"
              data-testid="week-story-open"
              onClick={() => {
                void loadStories().then((slides) => openStories(slides));
              }}
            >
              История недели
            </button>
          ) : null}
          <ShareWeekButton endDate={endDate} className="[&_button]:min-h-8 [&_button]:px-2.5 [&_button]:text-xs" />
          <button
            type="button"
            className="btn-quiet text-xs text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]"
            onClick={() => {
              hidePanelToday(PANEL_ID, endDate);
              setHidden(true);
            }}
          >
            Скрыть
          </button>
        </div>
      </div>

      {ritual ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Link
            href={withBasePath(`/ration?date=${endDate}`)}
            className="chip min-h-9 bg-[var(--accent-soft)] font-semibold text-[var(--accent-ink)]"
          >
            Открыть дневник
          </Link>
          <a
            href="#challenge"
            className="chip min-h-9 font-semibold text-[var(--accent-ink)]"
            onClick={(e) => {
              const el = document.getElementById("challenge");
              if (el) {
                e.preventDefault();
                el.scrollIntoView({ behavior: "smooth", block: "start" });
              }
            }}
          >
            К челленджу
          </a>
        </div>
      ) : null}

      <div className="mt-3 grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-[var(--surface-mist)]/70 px-3 py-2 text-center">
          <p className="text-xs text-[var(--muted)]">Дней с записями</p>
          <p className="text-lg font-bold text-[var(--accent-ink)]">{data.daysLogged}/7</p>
        </div>
        <div className="rounded-xl bg-[var(--surface-mist)]/70 px-3 py-2 text-center">
          <p className="text-xs text-[var(--muted)]">Среднее ккал</p>
          <p className="text-lg font-bold text-[var(--accent-ink)]">
            <WeekEnergy
              kcal={data.avgCalories}
              target={data.calorieTarget}
              hide={hideNumbers}
            />
          </p>
        </div>
        <div className="rounded-xl bg-[var(--surface-mist)]/70 px-3 py-2 text-center">
          <p className="text-xs text-[var(--muted)]">Вода/день</p>
          <p className="text-lg font-bold text-[var(--accent-ink)]">
            {data.avgWaterMl > 0 ? `${formatWaterLiters(data.avgWaterMl)} л` : "—"}
          </p>
        </div>
      </div>

      {data.fiberTarget != null || data.sugarTarget != null ? (
        <p className="mt-2 text-center text-xs text-[var(--accent-ink)]/90">
          {[
            data.fiberTarget != null
              ? `клетчатка ср. ${Math.round(data.avgFiber ?? 0)} / ${Math.round(data.fiberTarget)} г`
              : null,
            data.sugarTarget != null
              ? `сахар ср. ${Math.round(data.avgSugar ?? 0)} / ${Math.round(data.sugarTarget)} г`
              : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      ) : null}

      {(data.closestToTarget || data.hardestDay) && data.calorieTarget ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {data.closestToTarget ? (
            <div className="rounded-xl bg-[var(--surface-mist)]/70 px-3 py-2">
              <p className="text-xs text-[var(--accent)]">Ближе всего к цели</p>
              <p className="text-sm font-semibold text-[var(--foreground)]">
                <WeekEnergy kcal={data.closestToTarget.calories} target={data.calorieTarget} hide={hideNumbers} />
              </p>
              <p className="text-xs text-[var(--muted)]">{data.closestToTarget.date}</p>
            </div>
          ) : null}
          {data.hardestDay ? (
            <div className="rounded-xl bg-[var(--surface-mist)]/70 px-3 py-2">
              <p className="text-xs text-amber-600">Самый сложный день</p>
              <p className="text-sm font-semibold text-[var(--foreground)]">
                <WeekEnergy kcal={data.hardestDay.calories} target={data.calorieTarget} hide={hideNumbers} />
              </p>
              <p className="text-xs text-[var(--muted)]">
                {data.hardestDay.date} · один день не ломает тренд
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      {data.insights.length > 0 ? (
        <ul className="mt-3 space-y-1 text-sm text-[var(--accent-ink)]/90">
          {data.insights.map((line) => (
            <li key={line} className="flex gap-2">
              <span className="text-[var(--accent)]/40">·</span>
              <span>{line}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {stories ? <WeekStories slides={stories} onClose={() => setStories(null)} /> : null}
    </div>
  );
}

function WeekEnergy({ kcal, target, hide }: { kcal: number; target: number | null; hide: boolean }) {
  const [open, setOpen] = useState(false);
  if (!hide || open) return <>{kcal}</>;
  const band = energyBand({ eaten: kcal, target });
  return (
    <button type="button" className="min-h-11 font-bold text-[var(--foreground)]" aria-label={energyAria(kcal, band.word)} onClick={() => setOpen(true)}>
      {band.word}
    </button>
  );
}
