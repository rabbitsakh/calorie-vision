"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AppShell } from "@/components/AppShell";
import { AppSplash } from "@/components/AppSplash";
import { AuthGate } from "@/components/AuthGate";
import { DateNavBar } from "@/components/DateNavBar";
import { DailyLog } from "@/components/DailyLog";
import { RationDayProvider, useRationDay } from "@/components/RationDayProvider";
import { WaterTracker } from "@/components/WaterTracker";
import { MotivationQueue } from "@/components/MotivationQueue";
import { CelebrationOrchestrator } from "@/components/CelebrationOrchestrator";
import { OnboardingOverlay } from "@/components/OnboardingOverlay";
import { ProfileCompletionBanner } from "@/components/ProfileCompletionBanner";
import { TimezoneConflictBanner } from "@/components/TimezoneConflictBanner";
import { ShareMenu } from "@/components/ShareMenu";
import { ShoppingCountChip } from "@/components/ShoppingCountChip";
import { ReferralCapture } from "@/components/ReferralCapture";
import { FastingWindowBanner } from "@/components/FastingWindowBanner";
import { DayHero } from "@/components/DayHero";
import { DaySwipeRegion } from "@/components/DaySwipeRegion";
import { MomentHeroCard } from "@/components/MomentHeroCard";
import { EveningDaySummaryCard } from "@/components/EveningDaySummaryCard";
import { QuickLogStrip } from "@/components/QuickLogStrip";
import { useDayFeedEvents } from "@/components/useDayFeedEvents";
import { ChallengeStrip } from "@/components/ChallengeStrip";
import { LeafChestStrip } from "@/components/LeafChestStrip";
import { ProgressHintsRow } from "@/components/ProgressHintsRow";
import { DailyQuestsStrip } from "@/components/DailyQuestsStrip";
import { OfflineMealQueueBanner } from "@/components/OfflineMealQueueBanner";
import { BannerPriorityProvider } from "@/components/BannerPriority";
import { PendingConfirmBanner } from "@/components/PendingConfirmBanner";
import { FirstShareNudge } from "@/components/FirstShareNudge";
import { SevenDayAhaCard } from "@/components/SevenDayAhaCard";
import { MascotSaveReaction } from "@/components/MascotSaveReaction";
import { BadgeUnlockHost } from "@/components/BadgeUnlockHost";
import { formatDateWords } from "@/lib/dates";
import { DIET_TARGETS_CHANGED_EVENT } from "@/lib/diet-refresh";
import { cacheLoggedDaysTotal, claimOpenCameraAfterOnboarding, shouldShowFirstShareNudge } from "@/lib/first-hour-trust";
import { isCapacitorNative } from "@/lib/capacitor-bridge";
import {
  FOOD_SAVED_EVENT,
  openFoodAdd,
  requestOpenFoodAddPicker,
  requestOpenFoodCamera,
  requestOpenFoodText,
  requestOpenPendingConfirm,
} from "@/lib/open-food-camera";
import { WATER_LOGGED_EVENT } from "@/lib/open-water-quick";
import { parseMealQueryParam } from "@/lib/push-deeplink";
import { withBasePath } from "@/lib/paths";
import {
  shouldSkipRationBrandSplash,
  splashHoldAfterReadyMs,
} from "@/lib/splash-tips";
import { useSelectedDate, withDateQuery } from "@/lib/use-selected-date";
import { useTimezone } from "@/lib/use-timezone";
import { plannedDaySlots } from "@/lib/day-feed-events";
import { hourInTimezone } from "@/lib/meal-type";

const StreakWidget = dynamic(
  () => import("@/components/StreakWidget").then((m) => m.StreakWidget),
  { ssr: false, loading: () => null },
);
const WeeklyChallenge = dynamic(
  () => import("@/components/WeeklyChallenge").then((m) => m.WeeklyChallenge),
  { ssr: false, loading: () => null },
);
const DiaryNoteWidget = dynamic(
  () => import("@/components/DiaryNoteWidget").then((m) => m.DiaryNoteWidget),
  { ssr: false, loading: () => null },
);
const PushNotificationPrompt = dynamic(
  () => import("@/components/PushNotificationPrompt").then((m) => m.PushNotificationPrompt),
  { ssr: false, loading: () => null },
);
const PushSubscriptionResync = dynamic(
  () => import("@/components/PushSubscriptionResync").then((m) => m.PushSubscriptionResync),
  { ssr: false, loading: () => null },
);
const StreakNudge = dynamic(
  () => import("@/components/StreakNudge").then((m) => m.StreakNudge),
  { ssr: false, loading: () => null },
);
const DailySummaryCard = dynamic(
  () => import("@/components/DailySummaryCard").then((m) => m.DailySummaryCard),
  { ssr: false, loading: () => null },
);
const EveningCheckin = dynamic(
  () => import("@/components/EveningCheckin").then((m) => m.EveningCheckin),
  { ssr: false, loading: () => null },
);
const MotivationTip = dynamic(
  () => import("@/components/MotivationTip").then((m) => m.MotivationTip),
  { ssr: false, loading: () => null },
);
const ReferralNudge = dynamic(
  () => import("@/components/ReferralNudge").then((m) => m.ReferralNudge),
  { ssr: false, loading: () => null },
);
const PwaInstallOnboardingPrompt = dynamic(
  () =>
    import("@/components/PwaInstallWizard").then((m) => m.PwaInstallOnboardingPrompt),
  { ssr: false, loading: () => null },
);
const PwaInstallWizard = dynamic(
  () => import("@/components/PwaInstallWizard").then((m) => m.PwaInstallWizard),
  { ssr: false, loading: () => null },
);

const DayOpenedCelebration = dynamic(
  () => import("@/components/DayOpenedCelebration").then((m) => m.DayOpenedCelebration),
  { ssr: false },
);
const DailyGoalCelebration = dynamic(
  () => import("@/components/DailyGoalCelebration").then((m) => m.DailyGoalCelebration),
  { ssr: false },
);
const WaterGoalCelebration = dynamic(
  () => import("@/components/WaterGoalCelebration").then((m) => m.WaterGoalCelebration),
  { ssr: false },
);
const WeekPerfectCelebration = dynamic(
  () => import("@/components/WeekPerfectCelebration").then((m) => m.WeekPerfectCelebration),
  { ssr: false },
);
const CheckinDoneCelebration = dynamic(
  () => import("@/components/CheckinDoneCelebration").then((m) => m.CheckinDoneCelebration),
  { ssr: false },
);
const ProteinGoalCelebration = dynamic(
  () => import("@/components/ProteinGoalCelebration").then((m) => m.ProteinGoalCelebration),
  { ssr: false },
);
const StreakMilestoneCelebration = dynamic(
  () =>
    import("@/components/StreakMilestoneCelebration").then((m) => m.StreakMilestoneCelebration),
  { ssr: false },
);

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      aria-hidden
      className={`h-5 w-5 shrink-0 text-[var(--muted)] transition-transform ${open ? "rotate-180" : ""}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function RationBody({
  date,
  today,
  timezone,
  setDate,
  setPwaWizardOpen,
  pwaWizardOpen,
  openFoodPicker,
}: {
  date: string;
  today: string;
  timezone: string | null | undefined;
  setDate: (next: string) => void;
  pwaWizardOpen: boolean;
  setPwaWizardOpen: (v: boolean) => void;
  openFoodPicker: (mealType?: string) => void;
}) {
  const day = useRationDay();
  const [showHabits, setShowHabits] = useState(false);
  const [splashDone, setSplashDone] = useState(false);
  const splashStartedAt = useRef<number | null>(null);
  const habitsRef = useRef<HTMLDetailsElement | null>(null);

  const openHabitsPanel = useCallback(() => {
    setShowHabits(true);
  }, []);

  useEffect(() => {
    // Wave B2: AuthGate already showed boot → skip fullscreen brand splash.
    if (shouldSkipRationBrandSplash()) {
      if (!day.loading && (day.data || day.error)) {
        setSplashDone(true);
        splashStartedAt.current = null;
      }
      return;
    }
    // Date change / first paint: arm splash until bootstrap finishes.
    if (day.loading && !day.data) {
      if (splashStartedAt.current == null) {
        splashStartedAt.current = Date.now();
      }
      setSplashDone(false);
      return;
    }
    if (!day.loading && (day.data || day.error)) {
      // Wave B1: short brand beat + outro when ready (not a fixed 3s hold).
      const started = splashStartedAt.current ?? Date.now();
      const remaining = splashHoldAfterReadyMs(Date.now() - started);
      const t = window.setTimeout(() => {
        setSplashDone(true);
        splashStartedAt.current = null;
      }, remaining);
      return () => window.clearTimeout(t);
    }
  }, [day.loading, day.data, day.error]);

  const bump = day.bump;
  const refreshKey = day.refreshKey;
  const dayEvents = useDayFeedEvents(date, refreshKey);
  const plannedSlots = useMemo(
    () =>
      plannedDaySlots({
        isToday: date === today,
        hour: hourInTimezone(new Date(), timezone),
        hasWeight: day.data?.weightKg != null,
        loggedMealTypes: new Set(
          (day.data?.meals.entries ?? []).map((e) => e.mealType).filter((t): t is NonNullable<typeof t> => t != null),
        ),
      }),
    [date, today, timezone, day.data?.weightKg, day.data?.meals.entries],
  );
  const mealCount = useMemo(() => {
    if (Array.isArray(day.data?.meals.entries)) return day.data.meals.entries.length;
    return day.data?.meals.totalCalories ? 1 : 0;
  }, [day.data?.meals.entries, day.data?.meals.totalCalories]);
  const showShareNudge = date === today && shouldShowFirstShareNudge(mealCount);

  useEffect(() => {
    const onDietTargetsChanged = () => bump();
    window.addEventListener(DIET_TARGETS_CHANGED_EVENT, onDietTargetsChanged);
    return () => window.removeEventListener(DIET_TARGETS_CHANGED_EVENT, onDietTargetsChanged);
  }, [bump]);

  useEffect(() => {
    const onFoodSaved = () => bump();
    window.addEventListener(FOOD_SAVED_EVENT, onFoodSaved);
    return () => window.removeEventListener(FOOD_SAVED_EVENT, onFoodSaved);
  }, [bump]);

  useEffect(() => {
    const onWater = () => {
      void day.refresh(true);
    };
    window.addEventListener(WATER_LOGGED_EVENT, onWater);
    return () => window.removeEventListener(WATER_LOGGED_EVENT, onWater);
  }, [day.refresh]);

  useEffect(() => {
    const total = day.data?.streak?.daysLoggedTotal;
    if (typeof total === "number") cacheLoggedDaysTotal(total);
  }, [day.data?.streak?.daysLoggedTotal]);

  // Only splashDone dismisses — not the moment data arrives (that was the flash).
  const showSplash = !splashDone;
  const splashReady = Boolean(!day.loading && (day.data || day.error));

  useEffect(() => {
    if (showSplash) return;
    if (!claimOpenCameraAfterOnboarding()) return;
    // Double ping: FoodAddHost may still be wiring listeners after splash.
    const t1 = window.setTimeout(() => requestOpenFoodCamera(true), 400);
    const t2 = window.setTimeout(() => requestOpenFoodCamera(true), 1100);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [showSplash]);

  return (
    <BannerPriorityProvider>
    <>
      {showSplash ? (
        <AppSplash
          tipContext={{
            streak: day.data?.streak?.streak ?? null,
            loggedToday: day.data?.streak?.loggedToday ?? null,
            serverTip: day.data?.tip ?? null,
          }}
          ready={splashReady}
        />
      ) : null}

      <div className={`ration-page flex flex-col gap-0 ${showSplash ? "invisible h-0 overflow-hidden" : ""}`}>
        <OnboardingOverlay />
        <MascotSaveReaction />
        <PushSubscriptionResync />
        <ReferralCapture signedIn />

        {/* C1 — day theater: date band + giant % + timeline feed */}
        <DaySwipeRegion
          date={date}
          today={today}
          onDateChange={setDate}
          className="ration-day-scene flex flex-col gap-0"
        >
          <div className="ration-day-band">
            <DateNavBar
              date={date}
              today={today}
              refreshKey={refreshKey}
              onDateChange={setDate}
            />
          </div>
          {/* Today: «Сейчас главное» is the hero; past days keep the % theater. */}
          {date === today ? (
            <MomentHeroCard selectedDate={date} today={today} />
          ) : (
            <DayHero selectedDate={date} today={today} refreshKey={refreshKey} />
          )}
          <LeafChestStrip selectedDate={date} today={today} refreshKey={refreshKey} />
          {date === today ? (
            <EveningDaySummaryCard
              today={today}
              selectedDate={date}
              timezone={timezone}
              onSaved={bump}
            />
          ) : null}

          {/* First viewport ops: pending ∪ offline ∪ queue — one strip, then meal feed */}
          <div className="ration-day-ops">
            <PendingConfirmBanner selectedDate={date} compact />
            {day.error ? (
              <div className="ration-day-ops-row" role="alert">
                <div className="ration-day-ops-chip ration-day-ops-chip--warn flex items-center gap-2 text-sm">
                  <p className="min-w-0 flex-1 truncate font-semibold">
                    Не загрузился · {day.error}
                  </p>
                  <button
                    type="button"
                    className="offline-chrome-cta shrink-0"
                    disabled={day.loading}
                    onClick={() => void day.refresh()}
                  >
                    Обновить
                  </button>
                </div>
              </div>
            ) : day.fromCache ? (
              <div className="ration-day-ops-row" role="status">
                <div className="ration-day-ops-chip flex items-center gap-2 text-sm">
                  <p className="min-w-0 flex-1 truncate font-semibold text-[var(--offline-glass-ink)]">
                    {day.data?.meals.entries?.length
                      ? "День с устройства"
                      : "День подгружается"}
                  </p>
                  <button
                    type="button"
                    className="offline-chrome-link shrink-0"
                    disabled={day.loading}
                    onClick={() => void day.refresh(false)}
                  >
                    Обновить
                  </button>
                </div>
              </div>
            ) : null}
            <OfflineMealQueueBanner
              selectedDate={date}
              compact
              onFlushed={bump}
              onRecognitionReady={(readyDate) => {
                bump();
                if (readyDate === date) {
                  requestOpenPendingConfirm();
                }
              }}
            />
          </div>

          {/* D1 — meal timeline on the same plane */}
          <div className="ration-day-feed ration-meal-feed">
            <DailyLog
              selectedDate={date}
              refreshKey={refreshKey}
              compact
              sceneFeed
              timezone={timezone}
              onChanged={bump}
              onTotalsChange={() => {}}
              onAddFood={openFoodPicker}
              onAddFoodText={() => requestOpenFoodText()}
              dayEvents={dayEvents}
              plannedSlots={plannedSlots}
            />
          </div>

          <QuickLogStrip
            selectedDate={date}
            refreshKey={refreshKey}
            mealCount={mealCount}
            onSaved={bump}
          />
        </DaySwipeRegion>

        {/* Layer 3 — soft day voice + water + «Ещё» after the diary composition */}
        <div className="ration-day-more mt-3 flex flex-col gap-3 px-0.5 pb-1 md:gap-3.5">
          <ProfileCompletionBanner />
          <TimezoneConflictBanner />
          <FastingWindowBanner isToday={date === today} />

          {/* Utility stays on the day surface; retention/gamification behind «Ещё». */}
          <WaterTracker selectedDate={date} compact />

          <CelebrationOrchestrator>
          {/* Interrupt-only: at-risk streak (quietHide / self-gated). */}
          <StreakNudge
            selectedDate={date}
            today={today}
            refreshKey={refreshKey}
            onAddFood={openFoodPicker}
            quietHide
          />

          {/* G2 adult: one door for quests, habits, summary, tips, install. */}
          <details
            ref={habitsRef}
            id="habits-panel"
            className="group scroll-mt-3 rounded-[var(--radius-lg)] border border-[var(--border-quiet)] bg-[var(--surface-mist)]/40 open:bg-[var(--surface-mist)]/70"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-left md:px-5 [&::-webkit-details-marker]:hidden">
              <div className="min-w-0">
                <p className="font-semibold text-[var(--foreground)]">Ещё на сегодня</p>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  Привычки, план, итог, установка
                </p>
              </div>
              <span
                className="shrink-0 text-[var(--muted)] transition-transform group-open:rotate-180"
                aria-hidden
              >
                ▾
              </span>
            </summary>
            <div className="flex flex-col gap-3 border-t border-[var(--border-quiet)] px-3 py-3 md:px-4">
              <DailyQuestsStrip selectedDate={date} today={today} refreshKey={refreshKey} />

              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--surface-mist)]/70 px-3 py-2.5 text-left"
                onClick={() => setShowHabits(true)}
                aria-expanded={showHabits}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--foreground)]">Привычки и план</p>
                  <p className="mt-0.5 text-xs text-[var(--muted)]">
                    Серия, челлендж, покупки, заметки
                  </p>
                </div>
                <ChevronIcon open={showHabits} />
              </button>

              <p className="flex flex-wrap items-center gap-x-1 px-0.5 text-sm font-medium text-[var(--muted-strong)]">
                <Link
                  href={withDateQuery("/plan", date)}
                  className="font-semibold text-[var(--accent-ink)] hover:underline"
                >
                  План недели
                </Link>
                <span className="text-[var(--muted)]" aria-hidden>
                  ·
                </span>
                <Link
                  href={`${withDateQuery("/plan", date)}#shopping`}
                  className="inline-flex items-center gap-1 hover:text-[var(--accent-ink)] hover:underline"
                >
                  Покупки
                  <ShoppingCountChip date={date} />
                </Link>
              </p>

              <EveningCheckin today={today} selectedDate={date} timezone={timezone} />
              {date === today ? <DailySummaryCard today={today} /> : null}

              <details className="rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--surface-mist)]/70">
                <summary className="cursor-pointer list-none px-3 py-2.5 text-sm font-semibold text-[var(--muted-strong)] [&::-webkit-details-marker]:hidden">
                  Подсказки
                </summary>
                <div className="flex flex-col gap-2 border-t border-[var(--border-hairline)] px-3 py-2.5">
                  {/* D28: one soft tip at a time */}
                  <MotivationQueue>
                    <MotivationTip today={today} selectedDate={date} quietHide />
                    <ReferralNudge today={today} selectedDate={date} quietHide />
                    <SevenDayAhaCard today={today} selectedDate={date} />
                  </MotivationQueue>
                </div>
              </details>

              <details className="rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--surface-mist)]/70">
                <summary className="cursor-pointer list-none px-3 py-2.5 text-sm font-semibold text-[var(--muted-strong)] [&::-webkit-details-marker]:hidden">
                  Установка и напоминания
                </summary>
                <div className="flex flex-col gap-2 border-t border-[var(--border-hairline)] px-3 py-2.5">
                  {!showShareNudge ? <ShareMenu date={date} className="px-0.5" /> : null}
                  {/* D28: share nudge → PWA → push — one install prompt at a time */}
                  <MotivationQueue>
                    <FirstShareNudge date={date} today={today} mealCount={mealCount} />
                    {!isCapacitorNative() ? (
                      <PwaInstallOnboardingPrompt onOpenWizard={() => setPwaWizardOpen(true)} />
                    ) : null}
                    <PushNotificationPrompt />
                  </MotivationQueue>
                </div>
              </details>
            </div>
          </details>

          {showHabits
            ? createPortal(
                <div
                  className="habits-sheet fixed inset-0 z-[70] flex items-end justify-center bg-[var(--scrim)] p-0 sm:items-center sm:p-4"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="habits-sheet-title"
                  onClick={() => setShowHabits(false)}
                >
                  <div
                    className="habits-sheet-panel flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-[var(--radius-lg)] sm:rounded-[var(--radius-lg)]"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-3.5">
                      <div className="min-w-0">
                        <p
                          id="habits-sheet-title"
                          className="font-display text-[1.05rem] font-semibold tracking-tight text-[var(--foreground)]"
                        >
                          Привычки и план
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--muted)]">Серия, челлендж, покупки, заметки</p>
                      </div>
                      <button
                        type="button"
                        className="btn-quiet text-sm text-[var(--muted)]"
                        onClick={() => setShowHabits(false)}
                      >
                        Закрыть
                      </button>
                    </div>
                    <div className="flex flex-col gap-3 overflow-y-auto p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:gap-4 md:p-4">
                      <StreakWidget selectedDate={date} refreshKey={refreshKey} compact />
                      <WeeklyChallenge
                        selectedDate={date}
                        refreshKey={refreshKey}
                        onStarted={bump}
                      />
                      <ProgressHintsRow refreshKey={refreshKey} />
                      <ChallengeStrip
                        selectedDate={date}
                        refreshKey={refreshKey}
                        onOpenHabits={openHabitsPanel}
                      />
                      <p className="flex flex-wrap items-center gap-x-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--accent-summary-soft)]/80 px-3 py-2.5 text-sm font-medium text-[var(--muted-strong)]">
                        <Link
                          href={withDateQuery("/plan", date)}
                          className="font-semibold text-[var(--accent-ink)] hover:underline"
                        >
                          План недели
                        </Link>
                        <span className="text-[var(--muted)]" aria-hidden>
                          ·
                        </span>
                        <Link
                          href={`${withDateQuery("/plan", date)}#shopping`}
                          className="inline-flex items-center gap-1 hover:text-[var(--accent-ink)] hover:underline"
                        >
                          Покупки
                          <ShoppingCountChip date={date} />
                        </Link>
                      </p>
                      <DiaryNoteWidget selectedDate={date} />
                    </div>
                  </div>
                </div>,
                document.documentElement,
              )
            : null}

          <DayOpenedCelebration today={today} selectedDate={date} refreshKey={refreshKey} />
          <DailyGoalCelebration today={today} selectedDate={date} refreshKey={refreshKey} />
          <StreakMilestoneCelebration today={today} selectedDate={date} refreshKey={refreshKey} />
          <WaterGoalCelebration today={today} selectedDate={date} refreshKey={refreshKey} />
          <ProteinGoalCelebration today={today} selectedDate={date} refreshKey={refreshKey} />
          <WeekPerfectCelebration today={today} selectedDate={date} refreshKey={refreshKey} />
          <CheckinDoneCelebration today={today} selectedDate={date} refreshKey={refreshKey} />
          <BadgeUnlockHost refreshKey={refreshKey} />
          </CelebrationOrchestrator>

          <PwaInstallWizard
            open={pwaWizardOpen}
            prefer="auto"
            onClose={() => setPwaWizardOpen(false)}
          />
        </div>
      </div>
    </>
    </BannerPriorityProvider>
  );
}

function RationShell({
  date,
  today,
  timezone,
  setDate,
}: {
  date: string;
  today: string;
  timezone: string | null | undefined;
  setDate: (next: string) => void;
}) {
  const [pwaWizardOpen, setPwaWizardOpen] = useState(false);
  const openFoodPicker = useCallback(
    (mealType?: string) => requestOpenFoodAddPicker(mealType ? { mealType } : {}),
    [],
  );

  return (
    <AppShell title={date === today ? "Сегодня" : formatDateWords(date)} compact date={date}>
      <RationBody
        date={date}
        today={today}
        timezone={timezone}
        setDate={setDate}
        pwaWizardOpen={pwaWizardOpen}
        setPwaWizardOpen={setPwaWizardOpen}
        openFoodPicker={openFoodPicker}
      />
    </AppShell>
  );
}

export default function RationPage() {
  const timezone = useTimezone();
  const { date, setDate, today } = useSelectedDate(timezone);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const meal = parseMealQueryParam(params.get("meal"));
    if (!meal) return;
    openFoodAdd({ mode: "photo", openCamera: true, mealType: meal });
    const clean = withBasePath("/ration");
    window.history.replaceState({}, "", clean.endsWith("/") ? clean : `${clean}/`);
  }, []);

  return (
    <AuthGate>
      <RationDayProvider date={date} today={today}>
        <RationShell
          date={date}
          today={today}
          timezone={timezone}
          setDate={setDate}
        />
      </RationDayProvider>
    </AuthGate>
  );
}
