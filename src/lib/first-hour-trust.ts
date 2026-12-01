/**
 * Wave 14 — first-hour trust helpers (local gates, no server).
 */

const OPEN_CAMERA_AFTER_ONBOARDING_KEY = "cv-open-camera-after-onboarding";
const FIRST_SHARE_NUDGE_KEY = "cv-first-share-nudge-seen";
const SEVEN_DAY_AHA_KEY = "cv-seven-day-aha-seen";
const LOGGED_DAYS_CACHE_KEY = "cv-logged-days-count-v1";
const OFFLINE_QUEUE_COACH_KEY = "cv-offline-queue-coach-seen";

function store(): Storage | null {
  try {
    const root = globalThis as typeof globalThis & {
      window?: { localStorage?: Storage };
      localStorage?: Storage;
    };
    return root.window?.localStorage ?? root.localStorage ?? null;
  } catch {
    return null;
  }
}

/** After onboarding photo CTA — ration should open camera once. */
export function markOpenCameraAfterOnboarding(): void {
  store()?.setItem(OPEN_CAMERA_AFTER_ONBOARDING_KEY, "1");
}

export function claimOpenCameraAfterOnboarding(): boolean {
  const s = store();
  if (!s || s.getItem(OPEN_CAMERA_AFTER_ONBOARDING_KEY) !== "1") return false;
  s.removeItem(OPEN_CAMERA_AFTER_ONBOARDING_KEY);
  return true;
}

/** Soft share-day nudge after first complete day — once per device. */
export function shouldShowFirstShareNudge(mealCountToday: number): boolean {
  if (mealCountToday < 1) return false;
  // Keep ShareMenu available during first-week quiet (nudge itself stays hidden).
  if (isFirstWeekQuiet(7)) return false;
  const s = store();
  if (!s || s.getItem(FIRST_SHARE_NUDGE_KEY) === "1") return false;
  return true;
}

export function markFirstShareNudgeSeen(): void {
  store()?.setItem(FIRST_SHARE_NUDGE_KEY, "1");
}

/** One-shot coach on the offline queue banner. */
export function shouldShowOfflineQueueCoach(): boolean {
  const s = store();
  if (!s || s.getItem(OFFLINE_QUEUE_COACH_KEY) === "1") return false;
  return true;
}

export function markOfflineQueueCoachSeen(): void {
  store()?.setItem(OFFLINE_QUEUE_COACH_KEY, "1");
}

/** Cache days-logged total from streak payload for quiet gates. */
export function cacheLoggedDaysTotal(count: number): void {
  if (!Number.isFinite(count) || count < 0) return;
  store()?.setItem(LOGGED_DAYS_CACHE_KEY, String(Math.floor(count)));
}

export function getCachedLoggedDaysTotal(): number {
  const raw = store()?.getItem(LOGGED_DAYS_CACHE_KEY);
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/** Hide referral / chest noise until user has a real first week. */
export function isFirstWeekQuiet(minDays = 7): boolean {
  return getCachedLoggedDaysTotal() < minDays;
}

/**
 * Growth surfaces (PWA soft prompt, push, share nudge, referral) wait until
 * the diary habit exists — onboarding remains the only install interrupt.
 */
export function shouldShowGrowthNudges(minDays = 7): boolean {
  return !isFirstWeekQuiet(minDays);
}

/** One soft «aha» after a week of logging or after the 7th day since registration. */
export function shouldShowSevenDayAha(
  daysLoggedTotal: number,
  daysSinceRegistration?: number | null,
): boolean {
  const weekDone =
    daysLoggedTotal >= 7 ||
    (daysSinceRegistration != null && daysSinceRegistration >= 7);
  if (!weekDone) return false;
  const s = store();
  if (!s || s.getItem(SEVEN_DAY_AHA_KEY) === "1") return false;
  return true;
}

export function markSevenDayAhaSeen(): void {
  store()?.setItem(SEVEN_DAY_AHA_KEY, "1");
}
