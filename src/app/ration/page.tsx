"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { AppSplash } from "@/components/AppSplash";
import { AuthGate } from "@/components/AuthGate";
import { DateNavBar } from "@/components/DateNavBar";
import { DailyLog } from "@/components/DailyLog";
import { DayCard } from "@/components/DayCard";
import { DayProgressCard } from "@/components/DayProgressCard";
import { HomeMasthead } from "@/components/HomeMasthead";
import { LeafChestStrip } from "@/components/LeafChestStrip";
import { WaterTracker } from "@/components/WaterTracker";
import { RationDayProvider, useRationDay } from "@/components/RationDayProvider";
import { MotivationQueue } from "@/components/MotivationQueue";
import { CelebrationOrchestrator } from "@/components/CelebrationOrchestrator";
import { OnboardingOverlay } from "@/components/OnboardingOverlay";
import { ProfileCompletionBanner } from "@/components/ProfileCompletionBanner";
import { TimezoneConflictBanner } from "@/components/TimezoneConflictBanner";
import { ReferralCapture } from "@/components/ReferralCapture";
import { FastingWindowBanner } from "@/components/FastingWindowBanner";
import { DaySwipeRegion } from "@/components/DaySwipeRegion";
import { MorningCard } from "@/components/MorningCard";
import { MomentHeroCard } from "@/components/MomentHeroCard";
import { QuickLogStrip } from "@/components/QuickLogStrip";
import { WhenVisible } from "@/components/WhenVisible";
import { useDayFeedEvents } from "@/components/useDayFeedEvents";
import { OfflineMealQueueBanner } from "@/components/OfflineMealQueueBanner";
import { BannerPriorityProvider } from "@/components/BannerPriority";
import { PendingConfirmBanner } from "@/components/PendingConfirmBanner";
import { MascotSaveReaction } from "@/components/MascotSaveReaction";
import { BadgeUnlockHost } from "@/components/BadgeUnlockHost";
import { formatDateWords } from "@/lib/dates";
import { DIET_TARGETS_CHANGED_EVENT } from "@/lib/diet-refresh";
import { cacheLoggedDaysTotal, claimOpenCameraAfterOnboarding } from "@/lib/first-hour-trust";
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
import { useSelectedDate } from "@/lib/use-selected-date";
import { useTimezone } from "@/lib/use-timezone";
import { plannedDaySlots } from "@/lib/day-feed-events";
import { intakeCountLabel } from "@/lib/home-screen";
import { hourInTimezone } from "@/lib/meal-type";

const PushSubscriptionResync = dynamic(
  () => import("@/components/PushSubscriptionResync").then((m) => m.PushSubscriptionResync),
  { ssr: false, loading: () => null },
);
const StreakNudge = dynamic(
  () => import("@/components/StreakNudge").then((m) => m.StreakNudge),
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
const SevenDayAhaCard = dynamic(
  () => import("@/components/SevenDayAhaCard").then((m) => m.SevenDayAhaCard),
  { ssr: false, loading: () => null },
);
const FirstShareNudge = dynamic(
  () => import("@/components/FirstShareNudge").then((m) => m.FirstShareNudge),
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
const DayGoalsScene = dynamic(
  () => import("@/components/DayGoalsScene").then((m) => m.DayGoalsScene),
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
  const [splashDone, setSplashDone] = useState(false);
  const splashStartedAt = useRef<number | null>(null);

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

        <DaySwipeRegion
          date={date}
          today={today}
          onDateChange={setDate}
          className="ration-day-scene flex flex-col gap-0"
        >
          <section className="day-zone" aria-label="Сейчас" data-testid="zone-now">
            <HomeMasthead date={date} />
            <div className="ration-day-band">
              <DateNavBar
                date={date}
                today={today}
                refreshKey={refreshKey}
                onDateChange={setDate}
              />
            </div>
            <DayCard
              selectedDate={date}
              today={today}
              action={date === today ? <MomentHeroCard selectedDate={date} today={today} part="action" /> : null}
            />
            {date === today ? <MorningCard today={today} /> : null}
            <div className="home-pair">
              <WaterTracker selectedDate={date} compact />
              <LeafChestStrip selectedDate={date} today={today} refreshKey={refreshKey} />
            </div>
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
                      {day.data?.meals.entries?.length ? "День с устройства" : "День подгружается"}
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
                  if (readyDate === date) requestOpenPendingConfirm();
                }}
              />
              <ProfileCompletionBanner />
              <TimezoneConflictBanner />
              <FastingWindowBanner isToday={date === today} />
            </div>
          </section>

          <section className="day-zone" aria-label="Дневник" data-testid="zone-diary">
            <QuickLogStrip
              selectedDate={date}
              refreshKey={refreshKey}
              mealCount={mealCount}
              onSaved={bump}
            />
            <div className="ration-day-feed ration-meal-feed home-has-feed-head">
              <div className="home-feed-head">
                <h2 className="ds-title">Лента дня</h2>
                <p className="ds-meta">{intakeCountLabel(mealCount)}</p>
              </div>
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
          </section>
        </DaySwipeRegion>

        <div className="day-below">
          <WhenVisible>
            <StreakNudge
              selectedDate={date}
              today={today}
              refreshKey={refreshKey}
              onAddFood={openFoodPicker}
              quietHide
            />
          </WhenVisible>

          <DayProgressCard
            date={date}
            today={today}
            timezone={timezone}
            refreshKey={refreshKey}
            onSaved={bump}
            setPwaWizardOpen={setPwaWizardOpen}
          />

          <WhenVisible>
            <MotivationQueue>
              <MotivationTip today={today} selectedDate={date} quietHide />
              <ReferralNudge today={today} selectedDate={date} quietHide />
              <SevenDayAhaCard today={today} selectedDate={date} />
              <FirstShareNudge date={date} today={today} mealCount={mealCount} />
            </MotivationQueue>
          </WhenVisible>

          <CelebrationOrchestrator>
            <DayOpenedCelebration today={today} selectedDate={date} refreshKey={refreshKey} />
            <DailyGoalCelebration today={today} selectedDate={date} refreshKey={refreshKey} />
            <DayGoalsScene today={today} />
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
