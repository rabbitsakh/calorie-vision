"use client";

import { useEffect, useState } from "react";
import { useOptionalRationDay } from "@/components/RationDayProvider";
import { freezeBannerCopy } from "@/lib/motivation-voice";
import { trackStreakFreezeGoal } from "@/lib/metrika-funnel";
import { formatDateShort } from "@/lib/dates";
import { withBasePath } from "@/lib/paths";
import { hidePanelToday, isPanelHiddenToday, showPanelToday } from "@/lib/panel-visibility";
import { pluralDays } from "@/lib/russian-text";
import {
  shouldShowStreakSaved,
  streakSavedEvent,
  streakShieldCopy,
} from "@/lib/streak-shield";
import { HowCountedButton } from "@/components/HowCountedSheet";
import { StreakGlyph } from "@/components/StreakIcon";
import type { StreakPauseView } from "@/lib/streak-pause";

const PANEL_ID = "streak";

type StreakData = {
  streak: number;
  longestStreak: number;
  nextMilestone: number | null;
  daysUntilNext: number | null;
  last14: Array<{ date: string; logged: boolean; frozen?: boolean }>;
  daysLoggedTotal: number;
  canFreezeYesterday?: boolean;
  freezeAvailable?: boolean;
  streakAtRisk?: boolean;
  daysLoggedThisWeek?: number;
  daysInWeekSoFar?: number;
  weekNudge?: string | null;
  frozenDates?: string[];
  pause?: StreakPauseView | null;
  pauseDates?: string[];
  pauseBlocked?: string | null;
};

function streakLabel(streak: number): string {
  if (streak >= 100) return "Легенда!";
  if (streak >= 30) return "Мастер привычки";
  if (streak >= 14) return "Две недели!";
  if (streak >= 7) return "Неделя без пропусков";
  if (streak >= 3) return "Хорошее начало";
  return "Начните сегодня";
}

function dayAbbr(dateKey: string): string {
  const days = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
  const d = new Date(dateKey + "T12:00:00Z");
  return days[d.getUTCDay()] ?? "";
}

function dayNum(dateKey: string): string {
  return String(new Date(dateKey + "T12:00:00Z").getUTCDate());
}

export function StreakWidget({
  selectedDate,
  refreshKey,
  compact = false,
  mini = false,
}: {
  selectedDate: string;
  refreshKey: number;
  /** Collapsed summary with expand for calendar/freeze details. */
  compact?: boolean;
  /** One-line strip for collapsed habits accordion. */
  mini?: boolean;
}) {
  const day = useOptionalRationDay();
  const [data, setData] = useState<StreakData | null>(null);
  const [hidden, setHidden] = useState(false);
  const [freezing, setFreezing] = useState(false);
  const [expanded, setExpanded] = useState(!compact);
  const [pauseOpen, setPauseOpen] = useState(false);
  const [pauseDays, setPauseDays] = useState(3);
  const [pauseReason, setPauseReason] = useState<"vacation" | "sick">("vacation");
  const [pauseBusy, setPauseBusy] = useState(false);
  const [pauseError, setPauseError] = useState<string | null>(null);

  async function loadStreak() {
    try {
      const resp = await fetch(withBasePath(`/api/streak?today=${selectedDate}`));
      if (!resp.ok) return;
      setData((await resp.json()) as StreakData);
    } catch {
      // non-critical
    }
  }

  useEffect(() => {
    setHidden(isPanelHiddenToday(PANEL_ID, selectedDate));
  }, [selectedDate]);

  useEffect(() => {
    if (day?.data?.streak && (day.data.date === selectedDate || day.today === selectedDate)) {
      setData(day.data.streak);
      return;
    }
    if (day && (day.date === selectedDate || day.today === selectedDate) && day.loading) {
      return;
    }
    void loadStreak();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadStreak closes over selectedDate
  }, [selectedDate, refreshKey, day?.data, day?.loading, day?.date, day?.today]);

  function shiftDate(dateKey: string, days: number): string {
    const value = new Date(`${dateKey}T12:00:00Z`);
    value.setUTCDate(value.getUTCDate() + days);
    return value.toISOString().slice(0, 10);
  }

  async function sendPause(body: Record<string, unknown>) {
    setPauseBusy(true);
    setPauseError(null);
    try {
      const resp = await fetch(withBasePath("/api/streak-pause"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await resp.json().catch(() => null)) as { error?: string } | null;
      if (!resp.ok) {
        setPauseError(json?.error ?? "Не удалось сохранить паузу");
        return;
      }
      setPauseOpen(false);
      if (day?.refresh) await day.refresh(true);
      else await loadStreak();
    } finally {
      setPauseBusy(false);
    }
  }

  async function declarePause() {
    const today = day?.today ?? selectedDate;
    await sendPause({
      action: "start",
      start: today,
      end: shiftDate(today, pauseDays - 1),
      reason: pauseReason,
    });
  }

  async function applyStreakFreeze() {
    if (!data?.canFreezeYesterday || freezing) return;
    const yesterday = (() => {
      const d = new Date(selectedDate + "T12:00:00Z");
      d.setUTCDate(d.getUTCDate() - 1);
      return d.toISOString().slice(0, 10);
    })();

    setFreezing(true);
    try {
      const resp = await fetch(withBasePath("/api/streak"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: yesterday, today: selectedDate }),
      });
      if (resp.ok) {
        trackStreakFreezeGoal(yesterday);
        if (day?.refresh) {
          await day.refresh(true);
        } else {
          await loadStreak();
        }
      }
    } finally {
      setFreezing(false);
    }
  }

  if (!data) return null;

  const { streak, longestStreak, nextMilestone, daysUntilNext, last14, daysLoggedTotal } = data;
  const isRecord = streak >= longestStreak && streak > 1;
  const hasStreak = streak >= 1;

  if (mini) {
    return (
      <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-xl bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900">
        <StreakGlyph streak={hasStreak ? streak : 0} className="h-4 w-4 shrink-0" />
        <span className="truncate">
          {hasStreak
            ? `${streak} ${pluralDays(streak)}`
            : daysLoggedTotal > 0
              ? "Серия"
              : "Старт"}
        </span>
      </div>
    );
  }

  if (hidden) {
    return (
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 rounded-2xl border border-dashed border-[rgba(13,115,119,0.14)] px-4 py-2.5 text-sm text-[var(--muted)] hover:border-[rgba(13,115,119,0.22)]"
        onClick={() => { showPanelToday(PANEL_ID, selectedDate); setHidden(false); }}
      >
        <span className="flex items-center gap-1.5">
          <StreakGlyph streak={data.streak} className="h-4 w-4" />
          {data.streak >= 1
            ? `${data.streak} ${pluralDays(data.streak)} подряд`
            : data.daysLoggedTotal > 0
              ? "Продолжите серию сегодня"
              : "Начните серию сегодня"}
        </span>
        <span className="text-xs">Показать</span>
      </button>
    );
  }

  // Find the previous milestone for progress bar start
  const MILESTONES = [3, 7, 14, 30, 60, 100, 200, 365];
  const prevMilestone = MILESTONES.filter((m) => m <= streak).pop() ?? 0;
  const rangeStart = prevMilestone;
  const rangeEnd = nextMilestone ?? streak;
  const barPct = rangeEnd > rangeStart
    ? Math.round(((streak - rangeStart) / (rangeEnd - rangeStart)) * 100)
    : 100;

  return (
    <div className="rounded-[var(--radius-card)] bg-[var(--card)] p-4 shadow-[var(--shadow-card)]">
      {/* Заголовок на всю ширину, кнопки строкой ниже — иначе на 390px серия сжимается в столбец. */}
      <div className="flex flex-col gap-2">
        <button
          type="button"
          className="flex min-w-0 items-center gap-2 text-left"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
        >
          <StreakGlyph streak={hasStreak ? streak : 0} />
          <div className="min-w-0">
            <p className="text-lg font-bold text-[var(--foreground)]">
              {hasStreak
                ? `${streak} ${pluralDays(streak)} подряд`
                : daysLoggedTotal > 0 ? "Продолжите серию сегодня" : "Начните серию сегодня"}
            </p>
            <p className="text-xs font-semibold text-[var(--accent-ink)]" data-testid="streak-shield">
              {streakShieldCopy(data.freezeAvailable)}
            </p>
            {data.pause ? (
              <p className="text-sm font-semibold text-[var(--foreground)]" data-testid="streak-pause">
                {data.pause.label}
              </p>
            ) : null}
            <p className="text-xs text-[var(--muted)]">
              {compact && !expanded
                ? "Календарь и заморозка — нажмите"
                : hasStreak
                  ? streakLabel(streak)
                  : daysLoggedTotal > 0
                    ? `Лучший результат: ${longestStreak} ${pluralDays(longestStreak)}`
                    : "Добавьте первый приём пищи"}
            </p>
          </div>
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <HowCountedButton />
          {hasStreak && isRecord ? (
            <span className="shrink-0 rounded-full bg-[var(--chip-warm)] px-2.5 py-0.5 text-xs font-semibold text-[var(--chip-warm-ink)]">
              Рекорд!
            </span>
          ) : null}
          <button
            type="button"
            className="btn-quiet text-[var(--muted)]"
            onClick={() => { hidePanelToday(PANEL_ID, selectedDate); setHidden(true); }}
          >
            Скрыть
          </button>
        </div>
      </div>

      <StreakSavedNote today={selectedDate} frozenDates={data.frozenDates} streak={data.streak} />

      {expanded ? (
        <>
      {/* Progress to next milestone */}
      {hasStreak && nextMilestone ? (
        <div className="mt-3">
          <div className="mb-1 flex justify-between text-xs text-amber-700">
            <span>До {nextMilestone} дней</span>
            <span>{daysUntilNext} {pluralDays(daysUntilNext ?? 0)} осталось</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-amber-200">
            <div
              className="h-2 rounded-full bg-amber-500 transition-all duration-500"
              style={{ width: `${barPct}%` }}
            />
          </div>
        </div>
      ) : hasStreak && !nextMilestone ? (
        <p className="mt-2 text-sm font-semibold text-amber-800">
          🏆 Вы достигли {streak} дней! Невероятно!
        </p>
      ) : null}

      {data.pause ? (
        <button
          type="button"
          className="btn btn-secondary mt-3 min-h-11 px-3 text-sm"
          disabled={pauseBusy}
          onClick={() => void sendPause({ action: "end" })}
        >
          {pauseBusy ? "Сохраняем…" : data.pause.upcoming ? "Отменить паузу" : "Завершить паузу"}
        </button>
      ) : (
        <div className="mt-3">
          <button
            type="button"
            className="btn btn-secondary min-h-11 px-3 text-sm"
            disabled={pauseBusy || Boolean(data.pauseBlocked)}
            aria-expanded={pauseOpen}
            onClick={() => setPauseOpen((value) => !value)}
          >
            Пауза
          </button>
          {data.pauseBlocked ? <p className="mt-1 text-xs text-[var(--muted)]">{data.pauseBlocked}</p> : null}
          {pauseOpen ? (
            <div className="mt-2 rounded-xl border border-[var(--border-quiet)] p-3">
              <div className="flex flex-wrap gap-2">
                {([
                  ["vacation", "Отпуск"],
                  ["sick", "Болею"],
                ] as const).map(([reason, label]) => (
                  <button
                    key={reason}
                    type="button"
                    className={`btn min-h-11 px-3 text-sm ${pauseReason === reason ? "btn-primary" : "btn-secondary"}`}
                    aria-pressed={pauseReason === reason}
                    onClick={() => setPauseReason(reason)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {[1, 2, 3, 4, 5, 6, 7].map((days) => (
                  <button
                    key={days}
                    type="button"
                    className={`btn min-h-11 min-w-11 px-2 text-sm ${pauseDays === days ? "btn-primary" : "btn-secondary"}`}
                    aria-pressed={pauseDays === days}
                    onClick={() => setPauseDays(days)}
                  >
                    {days}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="btn btn-primary mt-3 min-h-11 px-4 text-sm"
                disabled={pauseBusy}
                onClick={() => void declarePause()}
              >
                {pauseBusy ? "Сохраняем…" : "Объявить паузу"}
              </button>
            </div>
          ) : null}
        </div>
      )}
      {pauseError ? <p className="mt-2 text-sm text-[var(--danger)]">{pauseError}</p> : null}

      {data.pause?.active ? null : data.canFreezeYesterday ? (
        <div className="mt-3 rounded-xl border border-[var(--border-quiet)] bg-[var(--accent-water-soft)]/70 px-3 py-2.5">
          <p className="text-sm text-[var(--accent-ink)]">
            {freezeBannerCopy()}
          </p>
          <button
            type="button"
            className="mt-2 text-sm font-semibold text-[var(--accent-ink)] hover:text-[var(--foreground)] disabled:opacity-60"
            disabled={freezing}
            onClick={() => void applyStreakFreeze()}
          >
            {freezing ? "Сохраняем…" : "❄️ Заморозить вчера"}
          </button>
        </div>
      ) : data.freezeAvailable && data.streakAtRisk ? null : data.freezeAvailable ? (
        <p className="mt-2 text-xs text-[var(--accent-ink)]">❄️ Заморозка доступна на этой неделе</p>
      ) : null}

      {/* Last 14 days mini-calendar */}
      <div className="mt-3">
        <p className="mb-1.5 text-xs text-amber-700">Последние 14 дней</p>
        <div className="flex gap-0.5">
          {last14.map(({ date, logged, frozen }) => {
            const isToday = date === selectedDate;
            const paused = data.pauseDates?.includes(date) ?? false;
            const active = logged || frozen;
            return (
              <div
                key={date}
                className="flex min-w-0 flex-1 flex-col items-center gap-0.5"
                title={`${formatDateShort(date)}: ${paused ? "пауза" : logged ? "есть записи" : frozen ? "заморожено" : "нет записей"}`}
              >
                <div
                  className={`h-6 w-full rounded-sm transition-colors ${
                    active
                      ? frozen && !logged
                        ? isToday
                          ? "bg-[var(--accent-water)]"
                          : "bg-[var(--accent-water)]/80"
                        : isToday
                          ? "bg-amber-500"
                          : "bg-amber-400"
                      : isToday
                        ? "bg-amber-100 ring-1 ring-amber-400"
                        : "bg-amber-100"
                  }`}
                />
                <span className="text-xs font-medium leading-none text-amber-700">
                  {dayNum(date)}
                </span>
              </div>
            );
          })}
        </div>
        <div className="mt-1 flex gap-0.5">
          {last14.map(({ date }) => (
            <div key={`day-${date}`} className="min-w-0 flex-1 text-center">
              <span className="text-xs text-amber-600">{dayAbbr(date)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Total stats */}
      <div className="mt-2 flex items-center justify-between">
        <p className="text-xs text-amber-700">
          Всего дней с записями: <span className="font-semibold">{daysLoggedTotal}</span>
        </p>
        {longestStreak >= 7 && !isRecord ? (
          <p className="text-xs text-amber-600">Лучший: {longestStreak} дней</p>
        ) : null}
      </div>

      {typeof data.daysLoggedThisWeek === "number" && typeof data.daysInWeekSoFar === "number" ? (
        <div className="mt-3 rounded-xl border border-amber-200/80 bg-white/60 px-3 py-2.5">
          <div className="mb-1.5 flex items-center justify-between text-xs text-amber-800">
            <span>На этой неделе</span>
            <span className="font-semibold">
              {data.daysLoggedThisWeek} / {data.daysInWeekSoFar}
            </span>
          </div>
          <div className="flex gap-1">
            {Array.from({ length: data.daysInWeekSoFar }).map((_, i) => (
              <div
                key={i}
                className={`h-1.5 flex-1 rounded-full ${
                  i < (data.daysLoggedThisWeek ?? 0) ? "bg-amber-500" : "bg-amber-100"
                }`}
              />
            ))}
          </div>
          {data.weekNudge ? (
            <p className="mt-2 text-xs text-amber-800">{data.weekNudge}</p>
          ) : null}
        </div>
      ) : null}
        </>
      ) : null}
    </div>
  );
}

const STREAK_SAVED_SEEN_KEY = "cv-streak-saved-seen";

function StreakSavedNote({
  today,
  frozenDates,
  streak,
}: {
  today: string;
  frozenDates?: string[];
  streak: number;
}) {
  const event = streakSavedEvent({ today, frozenDates: frozenDates ?? [], streak });
  const eventDate = event?.date ?? "";
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!eventDate) {
      setShow(false);
      return;
    }
    let seen: string | null = null;
    try {
      seen = localStorage.getItem(STREAK_SAVED_SEEN_KEY);
    } catch {
      seen = eventDate;
    }
    if (!shouldShowStreakSaved(seen, eventDate)) {
      setShow(false);
      return;
    }
    try {
      localStorage.setItem(STREAK_SAVED_SEEN_KEY, eventDate);
    } catch {
      // показ останется до перезагрузки
    }
    setShow(true);
  }, [eventDate]);

  if (!show || !event) return null;
  return (
    <p className="mt-2 text-sm text-[var(--muted-strong)]" data-testid="streak-saved">
      {event.text}
    </p>
  );
}
