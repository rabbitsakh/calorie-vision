"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useRationDay } from "@/components/RationDayProvider";
import { WhenVisible } from "@/components/WhenVisible";
import { computeDailyQuests } from "@/lib/daily-quests";
import { pluralDays } from "@/lib/russian-text";
import { withDateQuery } from "@/lib/use-selected-date";
import { formatWaterOf } from "@/lib/water-display";
import { isCapacitorNative } from "@/lib/capacitor-bridge";
import "@/styles/day-card.css";

const WaterTracker = dynamic(
  () => import("@/components/WaterTracker").then((m) => m.WaterTracker),
  { ssr: false, loading: () => null },
);
const LeafChestStrip = dynamic(
  () => import("@/components/LeafChestStrip").then((m) => m.LeafChestStrip),
  { ssr: false, loading: () => null },
);
const DailyQuestsStrip = dynamic(
  () => import("@/components/DailyQuestsStrip").then((m) => m.DailyQuestsStrip),
  { ssr: false, loading: () => null },
);
const WeeklyChallenge = dynamic(
  () => import("@/components/WeeklyChallenge").then((m) => m.WeeklyChallenge),
  { ssr: false, loading: () => null },
);
const StreakWidget = dynamic(
  () => import("@/components/StreakWidget").then((m) => m.StreakWidget),
  { ssr: false, loading: () => null },
);
const ProgressHintsRow = dynamic(
  () => import("@/components/ProgressHintsRow").then((m) => m.ProgressHintsRow),
  { ssr: false, loading: () => null },
);
const ChallengeStrip = dynamic(
  () => import("@/components/ChallengeStrip").then((m) => m.ChallengeStrip),
  { ssr: false, loading: () => null },
);
const EveningCheckin = dynamic(
  () => import("@/components/EveningCheckin").then((m) => m.EveningCheckin),
  { ssr: false, loading: () => null },
);
const EveningDaySummaryCard = dynamic(
  () => import("@/components/EveningDaySummaryCard").then((m) => m.EveningDaySummaryCard),
  { ssr: false, loading: () => null },
);
const DailySummaryCard = dynamic(
  () => import("@/components/DailySummaryCard").then((m) => m.DailySummaryCard),
  { ssr: false, loading: () => null },
);
const DiaryNoteWidget = dynamic(
  () => import("@/components/DiaryNoteWidget").then((m) => m.DiaryNoteWidget),
  { ssr: false, loading: () => null },
);
const ShoppingCountChip = dynamic(
  () => import("@/components/ShoppingCountChip").then((m) => m.ShoppingCountChip),
  { ssr: false, loading: () => null },
);
const ShareMenu = dynamic(
  () => import("@/components/ShareMenu").then((m) => m.ShareMenu),
  { ssr: false, loading: () => null },
);
const PushNotificationPrompt = dynamic(
  () => import("@/components/PushNotificationPrompt").then((m) => m.PushNotificationPrompt),
  { ssr: false, loading: () => null },
);
const PwaInstallOnboardingPrompt = dynamic(
  () => import("@/components/PwaInstallWizard").then((m) => m.PwaInstallOnboardingPrompt),
  { ssr: false, loading: () => null },
);
const MomentHeroCard = dynamic(
  () => import("@/components/MomentHeroCard").then((m) => m.MomentHeroCard),
  { ssr: false, loading: () => null },
);

export function DayProgressSheet({
  open,
  onClose,
  openerRef,
  title = "Прогресс дня",
  children,
}: {
  open: boolean;
  onClose: () => void;
  openerRef: RefObject<HTMLButtonElement | null>;
  title?: string;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const drag = useRef({ y: 0, active: false });
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const opener = openerRef.current;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
      if (opener && document.contains(opener)) opener.focus();
    };
  }, [open, onClose, openerRef]);

  if (!open || !mounted) return null;

  const finishDrag = (clientY: number) => {
    if (!drag.current.active || !panelRef.current) return;
    const dy = clientY - drag.current.y;
    drag.current.active = false;
    panelRef.current.style.transform = "";
    if (dy > 72) onClose();
  };

  return createPortal(
    <div
      className="day-progress-sheet"
      role="presentation"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        className="day-progress-sheet__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="day-progress-title"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="day-progress-sheet__handle"
          aria-label="Закрыть лист"
          onPointerDown={(event) => {
            drag.current = { y: event.clientY, active: true };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (!drag.current.active || !panelRef.current) return;
            const dy = Math.max(0, event.clientY - drag.current.y);
            panelRef.current.style.transform = `translateY(${dy}px)`;
          }}
          onPointerUp={(event) => finishDrag(event.clientY)}
          onPointerCancel={(event) => finishDrag(event.clientY)}
        >
          <span className="day-progress-sheet__grip" />
        </button>
        <div className="day-progress-sheet__head">
          <h2 id="day-progress-title">{title}</h2>
          <button ref={closeRef} type="button" className="btn-quiet" onClick={onClose}>
            Закрыть
          </button>
        </div>
        <div className="day-progress-sheet__body">{children}</div>
      </div>
    </div>,
    document.documentElement,
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="day-progress-section">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

export function DayProgressCard({
  date,
  today,
  timezone,
  refreshKey,
  onSaved,
  setPwaWizardOpen,
}: {
  date: string;
  today: string;
  timezone: string | null | undefined;
  refreshKey: number;
  onSaved: () => void;
  setPwaWizardOpen: (open: boolean) => void;
}) {
  const day = useRationDay();
  const [open, setOpen] = useState(false);
  const openRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const meals = day.data?.date === date ? day.data.meals : null;
  const water = day.data?.date === date ? day.data.water : null;
  const streak = day.data?.date === date ? (day.data.streak?.streak ?? 0) : 0;
  const quests = computeDailyQuests({
    mealCount: meals?.entries?.length ?? 0,
    waterMl: water?.totalMl ?? 0,
    waterTarget: water?.target ?? 0,
  });
  const required = quests.quests.filter((quest) => !quest.bonus);
  const done = required.filter((quest) => quest.done).length;
  const native = isCapacitorNative();

  return (
    <section className="day-progress" aria-label="Прогресс дня" data-testid="day-progress">
      <button
        ref={openRef}
        type="button"
        className="day-progress__open"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <span className="day-progress__title">Прогресс дня</span>
        <span className="day-progress__line">
          <span>
            Вода {water && water.target > 0 ? formatWaterOf(water.totalMl, water.target) : "—"}
          </span>
          <span>
            Квесты {done}/{required.length}
          </span>
          <span>
            Серия {streak} {pluralDays(streak)}
          </span>
        </span>
      </button>
      <WhenVisible>
        <WaterTracker selectedDate={date} compact />
        <LeafChestStrip selectedDate={date} today={today} refreshKey={refreshKey} />
      </WhenVisible>
      <DayProgressSheet open={open} onClose={close} openerRef={openRef}>
        {open ? (
          <>
            <Section title="Квесты">
              <DailyQuestsStrip selectedDate={date} today={today} refreshKey={refreshKey} />
            </Section>
            <Section title="Челлендж недели">
              <WeeklyChallenge selectedDate={date} refreshKey={refreshKey} onStarted={onSaved} />
            </Section>
            <Section title="Серия">
              <StreakWidget selectedDate={date} refreshKey={refreshKey} compact />
            </Section>
            <Section title="Привычки">
              <ProgressHintsRow refreshKey={refreshKey} />
              <ChallengeStrip selectedDate={date} refreshKey={refreshKey} onOpenHabits={close} />
              <EveningCheckin today={today} selectedDate={date} timezone={timezone} />
              {date === today ? (
                <EveningDaySummaryCard
                  today={today}
                  selectedDate={date}
                  timezone={timezone}
                  onSaved={onSaved}
                />
              ) : null}
              {date === today ? <DailySummaryCard today={today} /> : null}
            </Section>
            <Section title="Заметка дня">
              <DiaryNoteWidget selectedDate={date} />
            </Section>
            <Section title="Покупки">
              <p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold">
                <Link href={withDateQuery("/plan", date)} className="text-[var(--accent-ink)]">
                  План недели
                </Link>
                <Link
                  href={`${withDateQuery("/plan", date)}#shopping`}
                  className="inline-flex min-h-11 items-center gap-1 text-[var(--accent-ink)]"
                >
                  Список покупок
                  <ShoppingCountChip date={date} />
                </Link>
              </p>
            </Section>
            {date === today ? (
              <Section title="Ещё на сейчас">
                <MomentHeroCard selectedDate={date} today={today} part="extras" />
              </Section>
            ) : null}
            <Section title="Поделиться и напоминания">
              <ShareMenu date={date} />
              {!native ? <PwaInstallOnboardingPrompt onOpenWizard={() => setPwaWizardOpen(true)} /> : null}
              <PushNotificationPrompt />
            </Section>
          </>
        ) : null}
      </DayProgressSheet>
    </section>
  );
}
