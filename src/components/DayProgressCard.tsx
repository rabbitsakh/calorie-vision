"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useRef, useState, type ReactNode, type RefObject } from "react";
import { CloseDaySheet, OPEN_CLOSE_DAY_EVENT, useCloseDaySheet } from "@/components/CloseDaySheet";
import { NearestGoalPlaque } from "@/components/NearestGoalPlaque";
import { Sheet } from "@/components/ds/ui";
import { useRationDay } from "@/components/RationDayProvider";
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
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      restoreFocusRef={openerRef}
    >
      {children}
    </Sheet>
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
  const closeDay = useCloseDaySheet(date === today);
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
      <NearestGoalPlaque refreshKey={refreshKey} />
      <WaterTracker selectedDate={date} compact />
      <LeafChestStrip selectedDate={date} today={today} refreshKey={refreshKey} />
      {date === today ? (
        <button
          type="button"
          className="btn btn-secondary min-h-11 w-full"
          data-testid="close-day-open"
          onClick={() => window.dispatchEvent(new Event(OPEN_CLOSE_DAY_EVENT))}
        >
          Закрыть день
        </button>
      ) : null}
      <CloseDaySheet
        open={closeDay.open}
        onClose={() => closeDay.setOpen(false)}
        today={today}
        selectedDate={date}
        timezone={timezone}
        onSaved={onSaved}
      />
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
