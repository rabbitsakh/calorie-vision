import { NextRequest, NextResponse } from "next/server";
import { authorizeCron } from "@/lib/cron-auth";
import { prisma } from "@/lib/prisma";
import { toDateKeyTz } from "@/lib/dates";
import { sendPushNotification } from "@/lib/push";
import { discardFailedPushSubscription } from "@/lib/push-drop";
import { loadDayNorm, loadDisplayedWaterTargetMl } from "@/lib/day-norm-load";
import {
  buildReminderPayload,
  computeLastWeekStats,
  computeStreakStats,
  localHour,
  localWeekday,
  parsePushReminderPrefs,
  resolvePushTimezone,
  type ReminderKind,
  type UserReminderContext,
} from "@/lib/push-reminders";
import { isInQuietHours } from "@/lib/quiet-hours";
import { isInGymQuietWindow } from "@/lib/push-gym-reminder";
import {
  CLOSE_DAY_KIND,
  budgetRemaining,
  pickCloseDaySource,
  rankDueReminders,
} from "@/lib/push-budget";
import { closeDayLink } from "@/lib/push-deeplink";
import { pushWaterRequestId, reminderActions } from "@/lib/reminder-actions";
import { shiftDateKeyUtc } from "@/lib/streak-utils";
import { shouldSendWaterReminder } from "@/lib/water-pace";
import { resolveWaterTargetMl } from "@/lib/water-target";
import { readWaterPresetsFromUiPrefs } from "@/lib/water-presets";
export const dynamic = "force-dynamic";

async function loadUserReminderContext(
  userId: string,
  today: string,
  timezone: string,
): Promise<UserReminderContext> {
  const yesterday = shiftDateKeyUtc(today, -1);
  const [meals, waterTotal, diary, recentMeals, freezes, workoutSessions, yesterdayMeals] =
    await Promise.all([
      prisma.mealEntry.findMany({
        where: { userId, date: today },
        select: { calories: true, mealType: true },
      }),
      prisma.waterEntry.aggregate({
        where: { userId, date: today },
        _sum: { ml: true },
      }),
      prisma.diaryNote.findUnique({
        where: { userId_date: { userId, date: today } },
        select: { mood: true },
      }),
      prisma.mealEntry.findMany({
        where: { userId },
        select: { date: true },
        distinct: ["date"],
        orderBy: { date: "desc" },
      }),
      prisma.streakFreeze.findMany({
        where: { userId },
        select: { date: true },
      }),
      prisma.workoutSession.findMany({
        where: { userId, date: today },
        select: {
          startedAt: true,
          endedAt: true,
          exercises: {
            select: {
              sets: { select: { completed: true }, take: 8 },
            },
          },
        },
      }),
      prisma.mealEntry.findMany({
        where: { userId, date: yesterday },
        select: { mealType: true },
      }),
    ]);

  const mealDates = recentMeals.map((entry) => entry.date);
  const frozenDates = freezes.map((entry) => entry.date);
  const streakStats = computeStreakStats(mealDates, frozenDates, today);
  const weekStats = computeLastWeekStats(mealDates, today, timezone);

  const totalCalories = meals.reduce((sum, meal) => sum + meal.calories, 0);
  const dayNorm = await loadDayNorm(userId, today);
  const calorieTarget = dayNorm?.target.calories ?? null;
  const waterTargetMl = dayNorm
    ? dayNorm.target.waterMl
    : await loadDisplayedWaterTargetMl(userId, today);

  const lastMealDate = mealDates[0] ?? null;
  let daysSinceLastMeal: number | null = null;
  if (lastMealDate) {
    const lastMs = Date.parse(`${lastMealDate}T12:00:00Z`);
    const todayMs = Date.parse(`${today}T12:00:00Z`);
    if (Number.isFinite(lastMs) && Number.isFinite(todayMs)) {
      daysSinceLastMeal = Math.max(0, Math.round((todayMs - lastMs) / 86_400_000));
    }
  }

  const hasActiveWorkoutToday = workoutSessions.some(
    (s) => s.startedAt != null && s.endedAt == null,
  );
  const hasFinishedWorkoutToday = workoutSessions.some((s) => s.endedAt != null);
  const inWorkoutNow = isInGymQuietWindow(workoutSessions);
  const hasLoggedWorkoutSetToday = workoutSessions.some((s) =>
    s.exercises.some((ex) => ex.sets.some((set) => set.completed)),
  );

  return {
    today,
    mealCount: meals.length,
    totalCalories,
    calorieTarget,
    waterMl: waterTotal._sum.ml ?? 0,
    waterTargetMl,
    streak: streakStats.streak,
    streakBeforeToday: streakStats.streakBeforeToday,
    loggedToday: streakStats.loggedToday,
    mood: diary?.mood ?? null,
    hasBreakfast: meals.some((meal) => meal.mealType === "BREAKFAST"),
    hasLunch: meals.some((meal) => meal.mealType === "LUNCH"),
    hasDinner: meals.some((meal) => meal.mealType === "DINNER"),
    daysLoggedLastWeek: weekStats.daysLoggedLastWeek,
    daysInLastWeek: weekStats.daysInLastWeek,
    daysSinceLastMeal,
    hasActiveWorkoutToday,
    hasFinishedWorkoutToday,
    hasLoggedWorkoutSetToday,
    inWorkoutNow,
    yesterdayMealTypes: yesterdayMeals
      .map((meal) => meal.mealType)
      .filter((mealType): mealType is NonNullable<typeof mealType> => Boolean(mealType)),
  };
}

export async function GET(request: NextRequest) {
  if (!authorizeCron(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const vapidOk = Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
  if (!vapidOk) {
    return NextResponse.json({ error: "VAPID not configured" }, { status: 503 });
  }

  const dryRun = request.nextUrl.searchParams.get("dryRun") === "1";
  const now = new Date();

  try {
    const users = await prisma.user.findMany({
      where: {
        pushSubscriptions: { some: {} },
      },
      select: {
        id: true,
        timezone: true,
        quietHoursStart: true,
        quietHoursEnd: true,
        pushReminderPrefs: true,
        uiPrefsJson: true,
        pushSubscriptions: {
          select: { endpoint: true, p256dh: true, auth: true },
        },
      },
    });

    let sent = 0;
    let skipped = 0;
    const errors: string[] = [];
    const preview: Array<{ userId: string; kind: string; title: string; body: string }> = [];

    for (const user of users) {
      const timezone = resolvePushTimezone(user.timezone);
      const hour = localHour(timezone, now);
      const weekday = localWeekday(timezone, now);
      if (isInQuietHours(hour, user.quietHoursStart, user.quietHoursEnd)) {
        skipped += 1;
        continue;
      }
      const prefs = parsePushReminderPrefs(user.pushReminderPrefs);
      const ranked = rankDueReminders(hour, weekday, prefs);
      if (ranked.length === 0) {
        skipped += 1;
        continue;
      }

      const today = toDateKeyTz(now, timezone);
      const sentRows = await prisma.pushReminderLog.findMany({
        where: { userId: user.id, date: today },
        select: { kind: true },
      });
      const sentKinds = new Set(sentRows.map((row) => row.kind));
      let room = budgetRemaining(sentRows.length);
      if (room <= 0) {
        skipped += 1;
        continue;
      }

      const ctx = await loadUserReminderContext(user.id, today, timezone);
      const waterTarget = resolveWaterTargetMl(ctx.waterTargetMl);
      const presetMl = readWaterPresetsFromUiPrefs(user.uiPrefsJson)?.[0] ?? null;
      const yesterday = shiftDateKeyUtc(today, -1);

      for (const planned of ranked) {
        if (room <= 0) break;
        const kind = planned.kind;
        if (sentKinds.has(kind)) {
          skipped += 1;
          continue;
        }

        const paceOk = shouldSendWaterReminder({
          localHour: hour,
          waterMl: ctx.waterMl,
          targetMl: waterTarget,
        });
        let sourceKind: ReminderKind | null = kind === CLOSE_DAY_KIND ? null : kind;
        let payload = null;
        if (kind === CLOSE_DAY_KIND) {
          const picked = pickCloseDaySource(planned.sources ?? [], (source) => {
            if (source === "water_evening" && !paceOk) return null;
            return buildReminderPayload(source, ctx, { userId: user.id });
          });
          if (!picked) {
            skipped += 1;
            continue;
          }
          sourceKind = picked.kind;
          payload = {
            ...picked.payload,
            title: "Закрыть день",
            url: closeDayLink(),
            tag: "cv-close-day",
          };
        } else if (kind === "water_midday" && !paceOk) {
          skipped += 1;
          continue;
        } else {
          payload = buildReminderPayload(kind, ctx, { userId: user.id });
        }
        if (!payload || !sourceKind) {
          skipped += 1;
          continue;
        }

        const mealType =
          sourceKind === "breakfast"
            ? "BREAKFAST"
            : sourceKind === "lunch"
              ? "LUNCH"
              : sourceKind === "dinner" || sourceKind === "unlogged_dinner"
                ? "DINNER"
                : null;
        const actions = reminderActions({
          kind,
          sourceKind,
          waterPresetMl: presetMl,
          yesterdayHasMeal: mealType
            ? (ctx.yesterdayMealTypes ?? []).includes(mealType)
            : false,
        });
        const enriched = {
          ...payload,
          ...(actions.length > 0 ? { actions } : {}),
          meta: {
            kind,
            sourceKind,
            date: today,
            ml: presetMl ?? 250,
            clientRequestId: pushWaterRequestId(today, presetMl ?? 250),
            ...(mealType
              ? { fromDate: yesterday, toDate: today, mealType }
              : {}),
          },
        };

        if (dryRun) {
          preview.push({
            userId: user.id,
            kind,
            title: enriched.title,
            body: enriched.body,
          });
          room -= 1;
          continue;
        }

        // Claim the reminder slot before send to avoid double-delivery on overlapping crons.
        try {
          await prisma.pushReminderLog.create({
            data: { userId: user.id, kind, date: today },
          });
        } catch (error) {
          const code = (error as { code?: string } | null)?.code;
          if (code === "P2002") {
            skipped += 1;
            continue;
          }
          throw error;
        }

        let delivered = false;
        const droppedEndpoints = new Set<string>();
        for (const sub of user.pushSubscriptions) {
          if (droppedEndpoints.has(sub.endpoint)) continue;
          try {
            await sendPushNotification(
              {
                endpoint: sub.endpoint,
                keys: { p256dh: sub.p256dh, auth: sub.auth },
              },
              enriched,
            );
            sent += 1;
            delivered = true;
          } catch (error) {
            const failure = await discardFailedPushSubscription(error, {
              userId: user.id,
              endpoint: sub.endpoint,
              kind,
              logPrefix: "[cron/reminders] push",
            });
            if (failure.dropSubscription) {
              droppedEndpoints.add(sub.endpoint);
            }
            errors.push(failure.logLine);
          }
        }

        if (!delivered) {
          await prisma.pushReminderLog.deleteMany({
            where: { userId: user.id, kind, date: today },
          });
        } else {
          room -= 1;
          sentKinds.add(kind);
        }
      }
    }

    return NextResponse.json({
      sent,
      skipped,
      dryRun,
      preview: preview.slice(0, 20),
      errors: errors.slice(0, 10),
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Cron failed" }, { status: 500 });
  }
}
