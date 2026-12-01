/**
 * Local (on-device) reminders for the Capacitor RuStore APK.
 * Android WebView has no Web Push / PushManager.
 *
 * On the local shell we can use @capacitor/local-notifications. On
 * calorievision.ru Capacitor JS is not injected — MainActivity exposes
 * window.CvReminders (and CvSession for prefs) instead.
 */

import { isCapacitorNative } from "@/lib/capacitor-bridge";
import { isApkWebView } from "@/lib/capacitor-resume";
import { reminderDeepLink } from "@/lib/push-deeplink";
import {
  isReminderKind,
  type PushReminderPrefs,
  type ReminderKind,
} from "@/lib/push-reminder-schedule";
import {
  CLOSE_DAY_KIND,
  capDailyReminders,
  collapseReminderSchedule,
} from "@/lib/push-budget";
import { pushMealActionType, pushWaterRequestId, reminderActions } from "@/lib/reminder-actions";
import { toDateKeyTz } from "@/lib/dates";
import { shouldSendWaterReminder } from "@/lib/water-pace";
import { pickGymReminderCopy } from "@/lib/push-gym-reminder";
import { formatWaterLiters, formatWaterOf } from "@/lib/water-display";
import { WATER_DAILY_TARGET_ML } from "@/lib/water-target";
import { isInQuietHours } from "@/lib/quiet-hours";
import { getQuietHoursPrefs } from "@/lib/quiet-hours-prefs";
import { readRationDayCache } from "@/lib/ration-day-cache";
import { withBasePath } from "@/lib/paths";

type CvSessionBridge = {
  get: (key: string) => string | null;
  set: (key: string, value: string) => void;
  remove: (key: string) => void;
};

type CvRemindersBridge = {
  checkPermission: () => string;
  requestPermission: () => void;
  createChannel: () => void;
  schedule: (json: string) => string;
  cancelAll: () => void;
  fireTest: () => string;
};

export type CapLocalPermission = "granted" | "denied" | "prompt" | "unknown";

function cvSession(): CvSessionBridge | null {
  if (typeof window === "undefined") return null;
  try {
    const bridge = (window as Window & { CvSession?: CvSessionBridge }).CvSession;
    if (bridge && typeof bridge.get === "function" && typeof bridge.set === "function") {
      return bridge;
    }
  } catch {
    // ignore
  }
  return null;
}

/** Native reminder bridge — works on calorievision.ru (no Capacitor JS). */
export function cvReminders(): CvRemindersBridge | null {
  if (typeof window === "undefined") return null;
  try {
    const bridge = (window as Window & { CvReminders?: CvRemindersBridge }).CvReminders;
    if (
      bridge &&
      typeof bridge.checkPermission === "function" &&
      typeof bridge.requestPermission === "function" &&
      typeof bridge.schedule === "function"
    ) {
      return bridge;
    }
  } catch {
    // ignore
  }
  return null;
}

function normalizePermission(raw: string | null | undefined): CapLocalPermission {
  if (raw === "granted" || raw === "denied" || raw === "prompt") return raw;
  if (raw === "prompt-with-rationale") return "prompt";
  return "unknown";
}

export const CAP_REMINDERS_ENABLED_KEY = "cv-local-reminders-on";
const CAP_REMINDER_PREFS_KEY = "cv-local-reminder-prefs";
/** YYYY-MM-DD — skip scheduling gym nudge while user already trains / trained. */
export const GYM_REMINDER_SUPPRESS_DATE_KEY = "cv-gym-reminder-suppress-date";

/** Stable notification ids so we can cancel/reschedule by kind. */
export const CAP_REMINDER_IDS: Record<ReminderKind, number> = {
  weekly: 9101,
  reactivation: 9102,
  breakfast: 9103,
  lunch: 9104,
  water_midday: 9105,
  dinner: 9106,
  water_evening: 9107,
  calories: 9108,
  streak: 9109,
  checkin: 9110,
  gym: 9111,
  unlogged_dinner: 9112,
  evening_summary: 9113,
};

export const CAP_CLOSE_DAY_ID = 9114;

const ALL_REMINDER_IDS = [...Object.values(CAP_REMINDER_IDS), CAP_CLOSE_DAY_ID];

/** Lightweight diary context for local notification copy (last cached ration day). */
export type LocalReminderDiarySnapshot = {
  date: string;
  mealCount: number;
  totalCalories: number;
  calorieTarget: number | null;
  waterMl: number;
  waterTargetMl: number;
  hasBreakfast: boolean;
  hasLunch: boolean;
  hasDinner: boolean;
  streak: number;
  streakBeforeToday: number;
  loggedToday: boolean;
  hasMood: boolean;
};

type RationDayLike = {
  date: string;
  meals?: {
    entries?: Array<{ mealType?: string | null }>;
    totalCalories?: number;
    target?: { calories?: number } | null;
  };
  water?: { totalMl?: number; target?: number };
  streak?: {
    streak?: number;
    streakBeforeToday?: number;
    loggedToday?: boolean;
  };
  diaryMood?: string | null;
  week?: { calorieTarget?: number | null };
};

export function diarySnapshotFromRationDay(
  payload: RationDayLike | null | undefined,
): LocalReminderDiarySnapshot | null {
  if (!payload?.date) return null;
  const entries = payload.meals?.entries ?? [];
  const mealCount = entries.length;
  const types = new Set(entries.map((e) => e.mealType).filter(Boolean));
  const waterTarget = Number(payload.water?.target);
  const calorieTarget =
    payload.meals?.target?.calories ??
    payload.week?.calorieTarget ??
    null;
  return {
    date: payload.date,
    mealCount,
    totalCalories: Math.max(0, Math.round(Number(payload.meals?.totalCalories) || 0)),
    calorieTarget:
      calorieTarget != null && Number.isFinite(calorieTarget) && calorieTarget > 0
        ? Math.round(calorieTarget)
        : null,
    waterMl: Math.max(0, Math.round(Number(payload.water?.totalMl) || 0)),
    waterTargetMl:
      Number.isFinite(waterTarget) && waterTarget > 0
        ? Math.round(waterTarget)
        : WATER_DAILY_TARGET_ML,
    hasBreakfast: types.has("BREAKFAST"),
    hasLunch: types.has("LUNCH"),
    hasDinner: types.has("DINNER"),
    streak: Math.max(0, Math.floor(Number(payload.streak?.streak) || 0)),
    streakBeforeToday: Math.max(
      0,
      Math.floor(Number(payload.streak?.streakBeforeToday) || 0),
    ),
    loggedToday: Boolean(payload.streak?.loggedToday) || mealCount > 0,
    hasMood: Boolean(payload.diaryMood?.trim()),
  };
}

/** Prefer today's cache entry; fall back to the newest cached day. */
export function readLocalReminderDiarySnapshot(
  todayKey?: string | null,
): LocalReminderDiarySnapshot | null {
  if (typeof window === "undefined") return null;
  if (todayKey) {
    const today = diarySnapshotFromRationDay(readRationDayCache(todayKey));
    if (today) return today;
  }
  try {
    const raw = localStorage.getItem("cv-ration-day-cache-v1");
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, RationDayLike>;
    const keys = Object.keys(parsed).sort();
    const last = keys[keys.length - 1];
    if (!last) return null;
    return diarySnapshotFromRationDay(parsed[last]);
  } catch {
    return null;
  }
}

/** Copy with optional diary context from the last cached ration day. */
export function localReminderCopy(
  kind: ReminderKind | typeof CLOSE_DAY_KIND,
  snapshot?: LocalReminderDiarySnapshot | null,
): { title: string; body: string } {
  const s = snapshot ?? null;
  switch (kind) {
    case "breakfast":
      if (s?.hasBreakfast || (s?.loggedToday && s.mealCount > 0)) {
        return {
          title: "Завтрак",
          body:
            s.totalCalories > 0
              ? `Уже ${s.totalCalories} ккал сегодня — добавьте завтрак, если ещё не отметили.`
              : "Если завтрак ещё не в дневнике — отметьте его сейчас.",
        };
      }
      return { title: "Завтрак", body: "Запишите завтрак — день станет понятнее." };
    case "lunch":
      if (s?.hasLunch) {
        return {
          title: "Обед",
          body:
            s.totalCalories > 0
              ? `Обед уже есть · ${s.totalCalories} ккал за день. Можно добавить перекус.`
              : "Обед уже в дневнике — день открыт.",
        };
      }
      if (s && s.mealCount === 0) {
        return {
          title: "Обед",
          body: "День пока пустой — добавьте обед, чтобы открыть дневник.",
        };
      }
      if (s && s.totalCalories > 0) {
        return {
          title: "Обед",
          body: `Уже ${s.totalCalories} ккал — не забудьте записать обед.`,
        };
      }
      return { title: "Обед", body: "Не забудьте обед в дневнике." };
    case "unlogged_dinner":
      return { title: "Ужин", body: "Вы ещё не записали ужин." };
    case "dinner":
      if (s?.hasDinner) {
        return {
          title: "Ужин",
          body:
            s.totalCalories > 0
              ? `Ужин отмечен · ${s.totalCalories} ккал за день. Можно закрыть день чек-ином.`
              : "Ужин уже в дневнике.",
        };
      }
      if (s && s.mealCount === 0) {
        return {
          title: "Ужин",
          body: "Сегодня ещё нет приёмов пищи — добавьте хотя бы ужин.",
        };
      }
      if (s && s.totalCalories > 0) {
        return {
          title: "Ужин",
          body: `Уже ${s.totalCalories} ккал за день — не забудьте ужин.`,
        };
      }
      return { title: "Ужин", body: "Вечер — хорошее время закрыть день записью." };
    case "water_midday": {
      if (s) {
        const half = Math.round(s.waterTargetMl / 2);
        if (s.waterMl >= half) {
          return {
            title: "Вода",
            body: `${formatWaterOf(s.waterMl, s.waterTargetMl)} — половина цели уже есть.`,
          };
        }
        return {
          title: "Вода",
          body: `${formatWaterOf(s.waterMl, s.waterTargetMl)}. До половины цели ~${formatWaterLiters(Math.max(0, half - s.waterMl))} л.`,
        };
      }
      return { title: "Вода", body: "Стакан воды? Отметьте в приложении." };
    }
    case "water_evening": {
      if (s) {
        if (s.waterMl >= s.waterTargetMl) {
          return {
            title: "Вода вечером",
            body: `${formatWaterLiters(s.waterMl)} л — цель по воде на сегодня закрыта.`,
          };
        }
        return {
          title: "Вода вечером",
          body: `${formatWaterOf(s.waterMl, s.waterTargetMl)}. До цели ещё ${formatWaterLiters(Math.max(0, s.waterTargetMl - s.waterMl))} л.`,
        };
      }
      return { title: "Вода вечером", body: "Допить до цели по воде?" };
    }
    case "calories":
      if (s && s.mealCount > 0 && s.calorieTarget) {
        const pct = Math.round((s.totalCalories / s.calorieTarget) * 100);
        return {
          title: "Сводка за день",
          body: `${s.totalCalories} / ${s.calorieTarget} ккал (${pct}%). Гляньте рацион.`,
        };
      }
      if (s && s.mealCount > 0) {
        return {
          title: "Сводка за день",
          body: `${s.mealCount} ${s.mealCount === 1 ? "приём" : "приёма"}, ${s.totalCalories} ккал — откройте рацион.`,
        };
      }
      return { title: "Сводка за день", body: "Гляньте калории и БЖУ в рационе." };
    case "streak":
      if (s?.loggedToday && s.streak >= 1) {
        return {
          title: "Серия",
          body: `Серия ${s.streak} ${s.streak === 1 ? "день" : "дн."} — сегодня уже есть запись.`,
        };
      }
      if (s && s.streakBeforeToday >= 1 && !s.loggedToday) {
        return {
          title: "Серия",
          body: `Серия ${s.streakBeforeToday} дн. — одна запись до полуночи сохранит её.`,
        };
      }
      return { title: "Серия", body: "Одна запись — и день ваш." };
    case "evening_summary":
      return {
        title: "Подведём итог дня?",
        body: "На экране «Сегодня» — съеденное, норма и чем можно добрать.",
      };
    case "checkin":
      if (s?.hasMood) {
        return {
          title: "Вечерний чек-ин",
          body: "Настроение уже отмечено — можно просто глянуть итог дня.",
        };
      }
      if (s && s.mealCount > 0) {
        return {
          title: "Вечерний чек-ин",
          body: `${s.mealCount} ${s.mealCount === 1 ? "приём" : "приёма"}, ${s.totalCalories} ккал — как настроение?`,
        };
      }
      return { title: "Вечерний чек-ин", body: "Как прошёл день? Отметьте настроение." };
    case "weekly":
      return { title: "Итог недели", body: "Понедельник — короткий взгляд на прошлую неделю." };
    case "reactivation":
      return { title: "Мы рядом", body: "Без давления: можно просто открыть дневник." };
    case "close_day":
      if (s && s.mealCount > 0) {
        return {
          title: "Закрыть день",
          body: `Сегодня ${s.totalCalories} ккал. Итог, настроение и заметка — в одном листе.`,
        };
      }
      return {
        title: "Закрыть день",
        body: "Короткий итог дня, настроение и заметка.",
      };
    case "gym": {
      const copy = pickGymReminderCopy({
        today: s?.date ?? new Date().toISOString().slice(0, 10),
      });
      return { title: copy.title, body: copy.body };
    }
    default:
      return { title: "Calorie Vision", body: "Напоминание из дневника." };
  }
}

export function readGymReminderSuppressDate(): string | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(GYM_REMINDER_SUPPRESS_DATE_KEY);
    return raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function isGymReminderSuppressedForDate(todayKey: string): boolean {
  if (!todayKey) return false;
  return readGymReminderSuppressDate() === todayKey;
}

/** Mark today so APK does not fire «иди в зал» while training / after session. */
export function suppressGymReminderForDate(todayKey: string): void {
  if (!todayKey || !/^\d{4}-\d{2}-\d{2}$/.test(todayKey)) return;
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(GYM_REMINDER_SUPPRESS_DATE_KEY, todayKey);
  } catch {
    // private mode
  }
}

export const GYM_QUIET_UNTIL_KEY = "cv-gym-quiet-until";
/** Matches the server window: a live session mutes nudges for at most this long. */
export const LOCAL_GYM_QUIET_MS = 150 * 60_000;

export function readGymQuietUntil(): number | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const n = Number(localStorage.getItem(GYM_QUIET_UNTIL_KEY));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

function writeGymQuietUntil(until: number | null): void {
  try {
    if (typeof localStorage === "undefined") return;
    if (until == null) localStorage.removeItem(GYM_QUIET_UNTIL_KEY);
    else localStorage.setItem(GYM_QUIET_UNTIL_KEY, String(until));
  } catch {
    // private mode
  }
}

/**
 * Режим зала: a daily slot at `hour` falls inside [now, quietUntil] today.
 * Slots are hour-precise, so the current hour counts as muted.
 */
export function isHourInGymQuiet(
  hour: number,
  quietUntil: number | null,
  now: Date = new Date(),
): boolean {
  if (quietUntil == null || quietUntil <= now.getTime()) return false;
  const until = new Date(quietUntil);
  const sameDay = until.toDateString() === now.toDateString();
  const endHour = sameDay ? until.getHours() : 23;
  return hour >= now.getHours() && hour <= endHour;
}

/**
 * Capacitor LocalNotifications weekday: 1 = Sunday … 7 = Saturday.
 * Our schedule uses 0 = Sunday … 6 = Saturday (JS-style).
 */
export function toCapacitorWeekday(jsWeekday: number): number {
  const w = ((Math.trunc(jsWeekday) % 7) + 7) % 7;
  return w + 1;
}

export type CapReminderScheduleItem = {
  id: number;
  kind: ReminderKind | typeof CLOSE_DAY_KIND;
  title: string;
  body: string;
  hour: number;
  weekday?: number;
  actionTypeId?: string;
  actions?: Array<{ action: string; title: string }>;
};

export function buildCapacitorReminderSchedule(
  prefs?: PushReminderPrefs | null,
  quietStart?: number | null,
  quietEnd?: number | null,
  snapshot?: LocalReminderDiarySnapshot | null,
): CapReminderScheduleItem[] {
  const slots = collapseReminderSchedule(prefs);
  const diary = snapshot === undefined ? readLocalReminderDiarySnapshot() : snapshot;
  const suppressGymDate = readGymReminderSuppressDate();
  const gymQuietUntil = readGymQuietUntil();
  const now = new Date();
  const items: CapReminderScheduleItem[] = [];
  for (const slot of slots) {
    if (isInQuietHours(slot.hour, quietStart, quietEnd)) continue;
    if (slot.kind !== "gym" && isHourInGymQuiet(slot.hour, gymQuietUntil, now)) continue;
    // Already in the gym / finished today — do not schedule «иди в зал».
    if (slot.kind === "gym" && diary?.date && suppressGymDate === diary.date) {
      continue;
    }
    if (slot.kind === "gym" && !diary?.date && suppressGymDate) {
      const todayIso = new Date().toISOString().slice(0, 10);
      if (suppressGymDate === todayIso) continue;
    }
    if (slot.kind === "unlogged_dinner" && diary && diary.mealCount > 0) continue;
    if (slot.kind === "water_midday") {
      if (!diary) continue;
      if (
        !shouldSendWaterReminder({
          localHour: slot.hour,
          waterMl: diary.waterMl,
          targetMl: diary.waterTargetMl,
        })
      ) {
        continue;
      }
    }
    const copy = localReminderCopy(slot.kind, diary);
    const actions = reminderActions({
      kind: slot.kind,
      yesterdayHasMeal: false,
    });
    const actionTypeId = pushMealActionType(actions);
    items.push({
      id: slot.kind === CLOSE_DAY_KIND ? CAP_CLOSE_DAY_ID : CAP_REMINDER_IDS[slot.kind],
      kind: slot.kind,
      title: copy.title,
      body: copy.body,
      hour: slot.hour,
      ...(slot.weekday != null ? { weekday: slot.weekday } : {}),
      ...(actionTypeId ? { actionTypeId, actions } : {}),
    });
  }
  return capDailyReminders(items);
}

async function preferencesGet(key: string): Promise<string | null> {
  const native = cvSession();
  if (native) {
    try {
      const value = native.get(key);
      return value == null || value === "" ? null : String(value);
    } catch {
      // fall through
    }
  }
  if (!isCapacitorNative()) return null;
  try {
    const { Preferences } = await import("@capacitor/preferences");
    const { value } = await Preferences.get({ key });
    return value ?? null;
  } catch {
    return null;
  }
}

async function preferencesSet(key: string, value: string): Promise<void> {
  const native = cvSession();
  if (native) {
    try {
      native.set(key, value);
    } catch {
      // continue
    }
  }
  if (!isCapacitorNative()) return;
  try {
    const { Preferences } = await import("@capacitor/preferences");
    await Preferences.set({ key, value });
  } catch {
    // ignore
  }
}

async function preferencesRemove(key: string): Promise<void> {
  const native = cvSession();
  if (native) {
    try {
      native.remove(key);
    } catch {
      // continue
    }
  }
  if (!isCapacitorNative()) return;
  try {
    const { Preferences } = await import("@capacitor/preferences");
    await Preferences.remove({ key });
  } catch {
    // ignore
  }
}

async function loadStoredReminderPrefs(): Promise<PushReminderPrefs | null> {
  const raw = await preferencesGet(CAP_REMINDER_PREFS_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as PushReminderPrefs;
  } catch {
    return null;
  }
}

function inApkRemindersContext(): boolean {
  return Boolean(cvReminders()) || isApkWebView() || isCapacitorNative();
}

async function hasCapLocalNotificationsPlugin(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    const cap = (
      window as Window & {
        Capacitor?: {
          isNativePlatform?: () => boolean;
          isPluginAvailable?: (name: string) => boolean;
        };
      }
    ).Capacitor;
    if (!cap?.isNativePlatform?.()) return false;
    if (typeof cap.isPluginAvailable === "function") {
      return Boolean(cap.isPluginAvailable("LocalNotifications"));
    }
    return true;
  } catch {
    return false;
  }
}

export async function isCapacitorRemindersEnabled(): Promise<boolean> {
  if (!inApkRemindersContext()) return false;
  const value = await preferencesGet(CAP_REMINDERS_ENABLED_KEY);
  return value === "1";
}

export async function checkCapacitorNotificationPermission(): Promise<CapLocalPermission> {
  const bridge = cvReminders();
  if (bridge) {
    try {
      return normalizePermission(bridge.checkPermission());
    } catch {
      return "unknown";
    }
  }
  if (!(await hasCapLocalNotificationsPlugin())) return "unknown";
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    const status = await LocalNotifications.checkPermissions();
    return normalizePermission(status.display);
  } catch {
    return "unknown";
  }
}

export async function requestCapacitorNotificationPermission(): Promise<CapLocalPermission> {
  const bridge = cvReminders();
  if (bridge) {
    return new Promise((resolve) => {
      let settled = false;
      const finish = (status: CapLocalPermission) => {
        if (settled) return;
        settled = true;
        try {
          delete (window as Window & { __cvOnNotificationPermission?: unknown })
            .__cvOnNotificationPermission;
        } catch {
          // ignore
        }
        resolve(status);
      };
      const timer = window.setTimeout(() => {
        finish(normalizePermission(bridge.checkPermission()));
      }, 20_000);
      (
        window as Window & {
          __cvOnNotificationPermission?: (status: string) => void;
        }
      ).__cvOnNotificationPermission = (status: string) => {
        window.clearTimeout(timer);
        finish(normalizePermission(status));
      };
      try {
        bridge.requestPermission();
      } catch {
        window.clearTimeout(timer);
        finish("unknown");
      }
    });
  }
  if (!(await hasCapLocalNotificationsPlugin())) return "unknown";
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    const status = await LocalNotifications.requestPermissions();
    return normalizePermission(status.display);
  } catch {
    return "unknown";
  }
}

async function cancelAllReminderNotifications(): Promise<void> {
  const bridge = cvReminders();
  if (bridge) {
    try {
      bridge.cancelAll();
    } catch {
      // ignore
    }
    return;
  }
  if (!(await hasCapLocalNotificationsPlugin())) return;
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  await LocalNotifications.cancel({
    notifications: ALL_REMINDER_IDS.map((id) => ({ id })),
  });
}

async function registerLocalReminderActions(localNotifications: {
  registerActionTypes: (options: {
    types: Array<{ id: string; actions: Array<{ id: string; title: string }> }>;
  }) => Promise<void>;
}): Promise<void> {
  try {
    await localNotifications.registerActionTypes({
      types: [
        { id: "cv-water", actions: [{ id: "add_water", title: "+250 мл" }] },
        {
          id: "cv-meal-yesterday",
          actions: [
            { id: "like_yesterday", title: "Как вчера" },
            { id: "log", title: "Записать" },
          ],
        },
        { id: "cv-meal-log", actions: [{ id: "log", title: "Записать" }] },
      ],
    });
  } catch {
    // Оболочка без action types открывает приложение по тапу.
  }
}

async function runLocalReminderAction(
  actionId: string,
  extra: { kind?: string; url?: string } | null,
): Promise<void> {
  const open = () => {
    const kind = extra?.kind;
    const target =
      extra?.url ||
      (kind === CLOSE_DAY_KIND
        ? "/ration?closeDay=1"
        : kind && isReminderKind(kind)
          ? reminderDeepLink(kind)
          : "/ration");
    const path = target.startsWith("http")
      ? target
      : withBasePath(target.startsWith("/") ? target : `/${target}`);
    window.location.assign(path);
  };
  if (actionId === "add_water") {
    const date = toDateKeyTz(new Date());
    const ml = 250;
    try {
      const resp = await fetch(withBasePath("/api/water"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          ml,
          clientRequestId: pushWaterRequestId(date, ml),
        }),
      });
      if (!resp.ok) open();
      return;
    } catch {
      open();
      return;
    }
  }
  open();
}

export async function scheduleCapacitorLocalReminders(
  prefs?: PushReminderPrefs | null,
  quietStart?: number | null,
  quietEnd?: number | null,
  snapshot?: LocalReminderDiarySnapshot | null,
): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  if (!inApkRemindersContext()) {
    return { ok: false, error: "Доступно только в приложении" };
  }
  try {
    if (prefs != null) {
      await preferencesSet(CAP_REMINDER_PREFS_KEY, JSON.stringify(prefs));
    }
    const storedPrefs = prefs ?? (await loadStoredReminderPrefs());
    const items = buildCapacitorReminderSchedule(
      storedPrefs,
      quietStart,
      quietEnd,
      snapshot === undefined ? readLocalReminderDiarySnapshot() : snapshot,
    );

    const bridge = cvReminders();
    if (bridge) {
      bridge.createChannel?.();
      const payload = JSON.stringify(
        items.map((item) => ({
          id: item.id,
          title: item.title,
          body: item.body,
          hour: item.hour,
          minute: 0,
          ...(item.weekday != null ? { weekday: item.weekday } : {}),
        })),
      );
      const result = bridge.schedule(payload);
      if (typeof result === "string" && result.startsWith("error:")) {
        return { ok: false, error: result.slice("error:".length) || "Не удалось запланировать" };
      }
      return { ok: true, count: items.length };
    }

    if (!(await hasCapLocalNotificationsPlugin())) {
      return {
        ok: false,
        error: "Обновите приложение — мост напоминаний недоступен",
      };
    }

    const { LocalNotifications } = await import("@capacitor/local-notifications");
    await cancelAllReminderNotifications();
    if (items.length === 0) {
      return { ok: true, count: 0 };
    }
    await registerLocalReminderActions(LocalNotifications);
    await LocalNotifications.schedule({
      notifications: items.map((item) => ({
        id: item.id,
        title: item.title,
        body: item.body,
        channelId: "reminders",
        ...(item.actionTypeId ? { actionTypeId: item.actionTypeId } : {}),
        schedule: {
          allowWhileIdle: true,
          repeats: true,
          on: {
            hour: item.hour,
            minute: 0,
            ...(item.weekday != null
              ? { weekday: toCapacitorWeekday(item.weekday) }
              : {}),
          },
        },
        extra: {
          kind: item.kind,
          source: "capacitor-local",
          url:
            item.kind === CLOSE_DAY_KIND ? "/ration?closeDay=1" : reminderDeepLink(item.kind),
        },
      })),
    });
    return { ok: true, count: items.length };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Не удалось запланировать";
    return { ok: false, error: message };
  }
}

export async function ensureReminderNotificationChannel(): Promise<void> {
  if (!inApkRemindersContext()) return;
  const bridge = cvReminders();
  if (bridge) {
    try {
      bridge.createChannel();
    } catch {
      // ignore
    }
    return;
  }
  if (!(await hasCapLocalNotificationsPlugin())) return;
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    await LocalNotifications.createChannel({
      id: "reminders",
      name: "Напоминания",
      description: "Мягкие напоминания о еде, воде и серии",
      importance: 4,
      visibility: 1,
      sound: undefined,
      vibration: true,
    });
  } catch {
    // Older Android / plugin — channel optional
  }
}

export type EnableCapRemindersResult = { ok: true } | { ok: false; error: string };

export async function enableCapacitorLocalReminders(
  prefs?: PushReminderPrefs | null,
  quietStart?: number | null,
  quietEnd?: number | null,
): Promise<EnableCapRemindersResult> {
  if (!inApkRemindersContext()) {
    return { ok: false, error: "Доступно только в приложении" };
  }
  if (!cvReminders() && !(await hasCapLocalNotificationsPlugin())) {
    return {
      ok: false,
      error: "Обновите приложение из RuStore — в этой сборке нет моста уведомлений",
    };
  }
  await ensureReminderNotificationChannel();
  let permission = await checkCapacitorNotificationPermission();
  if (permission !== "granted") {
    permission = await requestCapacitorNotificationPermission();
  }
  // Re-check after dialog — some OEMs report late.
  if (permission !== "granted") {
    permission = await checkCapacitorNotificationPermission();
  }
  if (permission === "denied") {
    return {
      ok: false,
      error: "Уведомления запрещены. Разрешите их в настройках Android для Calorie Vision.",
    };
  }
  if (permission !== "granted") {
    return {
      ok: false,
      error:
        "Разрешение на уведомления не получено. Если диалог не появился — откройте настройки приложения → Уведомления.",
    };
  }
  const scheduled = await scheduleCapacitorLocalReminders(prefs, quietStart, quietEnd);
  if (!scheduled.ok) return scheduled;
  await preferencesSet(CAP_REMINDERS_ENABLED_KEY, "1");
  return { ok: true };
}

export async function disableCapacitorLocalReminders(): Promise<void> {
  if (!inApkRemindersContext()) return;
  try {
    await cancelAllReminderNotifications();
  } catch {
    // ignore
  }
  await preferencesRemove(CAP_REMINDERS_ENABLED_KEY);
}

export async function syncCapacitorLocalRemindersIfEnabled(
  prefs?: PushReminderPrefs | null,
  quietStart?: number | null,
  quietEnd?: number | null,
): Promise<void> {
  if (!(await isCapacitorRemindersEnabled())) return;
  await scheduleCapacitorLocalReminders(prefs, quietStart, quietEnd);
}

/**
 * Call when a workout starts / resumes / finishes so APK will not nudge «в зал».
 * Suppresses gym for today and rebuilds the local schedule without that slot.
 */
export async function suppressGymReminderTodayAndReschedule(
  todayKey: string,
): Promise<void> {
  suppressGymReminderForDate(todayKey);
  if (!inApkRemindersContext()) return;
  try {
    const quiet = getQuietHoursPrefs();
    await syncCapacitorLocalRemindersIfEnabled(undefined, quiet.start, quiet.end);
  } catch {
    // best-effort
  }
}

/**
 * Режим зала in APK: while a session is live, drop meal / water slots for the
 * next hours; on finish, restore the full schedule (minus today's gym slot).
 */
export async function setGymQuietMode(todayKey: string, live: boolean): Promise<void> {
  suppressGymReminderForDate(todayKey);
  writeGymQuietUntil(live ? Date.now() + LOCAL_GYM_QUIET_MS : null);
  if (!inApkRemindersContext()) return;
  try {
    const quiet = getQuietHoursPrefs();
    await syncCapacitorLocalRemindersIfEnabled(undefined, quiet.start, quiet.end);
  } catch {
    // best-effort
  }
}

/** After ration day loads — refresh notification copy from diary cache. */
export async function refreshCapacitorReminderCopyFromDiary(
  todayKey?: string | null,
): Promise<void> {
  if (!(await isCapacitorRemindersEnabled())) return;
  const snapshot = readLocalReminderDiarySnapshot(todayKey);
  const quiet = getQuietHoursPrefs();
  await scheduleCapacitorLocalReminders(undefined, quiet.start, quiet.end, snapshot);
}

export async function fireCapacitorTestReminder(): Promise<EnableCapRemindersResult> {
  if (!inApkRemindersContext()) {
    return { ok: false, error: "Доступно только в приложении" };
  }
  try {
    await ensureReminderNotificationChannel();
    const permission = await checkCapacitorNotificationPermission();
    if (permission !== "granted") {
      return { ok: false, error: "Сначала включите напоминания" };
    }
    const bridge = cvReminders();
    if (bridge) {
      const result = bridge.fireTest();
      if (typeof result === "string" && result.startsWith("error:")) {
        return {
          ok: false,
          error: result === "error:permission" ? "Сначала включите напоминания" : result.slice(6),
        };
      }
      return { ok: true };
    }
    if (!(await hasCapLocalNotificationsPlugin())) {
      return { ok: false, error: "Обновите приложение — мост напоминаний недоступен" };
    }
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    const at = new Date(Date.now() + 1500);
    await LocalNotifications.schedule({
      notifications: [
        {
          id: 9199,
          title: "Проверка напоминаний",
          body: "Если видите это — локальные уведомления в APK работают.",
          channelId: "reminders",
          schedule: { at, allowWhileIdle: true },
        },
      ],
    });
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Не удалось отправить тест";
    return { ok: false, error: message };
  }
}

/**
 * Wave E — tap on APK local reminder → same deep links as Web Push.
 * Returns unsubscribe; no-op outside Capacitor LocalNotifications.
 */
export async function subscribeLocalReminderDeepLinks(): Promise<() => void> {
  if (typeof window === "undefined") return () => {};
  if (!(await hasCapLocalNotificationsPlugin())) return () => {};
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    const handle = await LocalNotifications.addListener(
      "localNotificationActionPerformed",
      (event) => {
        const extra = (event.notification?.extra ?? null) as { kind?: string; url?: string } | null;
        const actionId = event.actionId ?? "";
        void runLocalReminderAction(actionId, extra);
      },
    );
    return () => {
      void handle.remove();
    };
  } catch {
    return () => {};
  }
}
