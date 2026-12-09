import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireSession } from "@/lib/auth-session";
import { baseItems } from "@/lib/collection-sets";
import { sessionQualifiesForGymReward } from "@/lib/gym-rewards";
import { growthPoints, stageRank, shownGrowthStage } from "@/lib/mascot-growth";
import { readBirthday, readBirthdayChangedOn } from "@/lib/birthday";
import { holidayEarnUpdates, holidayIdsForDate } from "@/lib/holiday-outfits";
import { OUTFIT_DEFS, outfitSeenKey } from "@/lib/mascot-outfits";
import { parseSceneChoice } from "@/lib/mascot-scenes";
import { cashierUnlocked, grantSecret, isEarlybirdMeal } from "@/lib/mascot-secrets";
import {
  HOLIDAY_OUTFIT_IDS,
  SECRET_OUTFIT_IDS,
  isIllustratedOutfitId,
  type HolidayOutfitId,
  type MascotOutfitId,
  type SecretOutfitId,
} from "@/lib/mascot-skin";
import { prisma } from "@/lib/prisma";
import { buildStreakPayload } from "@/lib/streak-payload";
import { WATER_HABIT_DAY_ML } from "@/lib/water-target";
import {
  buildWardrobeView,
  canEquip,
  localDateKey,
  seasonWindow,
  seasonalEarnUpdates,
  wardrobeTimeZone,
  type WardrobeFacts,
  type WardrobeView,
} from "@/lib/wardrobe-eligibility";
import {
  mergeWardrobe,
  parseEquipped,
  parseStoredJson,
  readWardrobe,
  type WardrobePrefs,
} from "@/lib/wardrobe-store";

export const dynamic = "force-dynamic";

/**
 * Владение значками, сундуками и коллекцией считается при каждом запросе.
 * Сезон пишется в uiPrefsJson.wardrobe.earned, иначе после окна наряд пропадёт.
 * UserReward не используем: эти строки входят в priorGrantCount сундука и в счётчик коллекции.
 * UserRewardSeen с ключом outfit:<id> коллекцию не портит: /api/collection считает «новое»
 * только по ключам COLLECTION_ITEMS.
 */

async function writePrefs(
  userId: string,
  change: (current: WardrobePrefs) => WardrobePrefs,
): Promise<WardrobePrefs> {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRawUnsafe<Array<{ uiPrefsJson: unknown }>>(
      "SELECT uiPrefsJson FROM `User` WHERE id = ? FOR UPDATE",
      userId,
    );
    const stored = parseStoredJson(rows[0]?.uiPrefsJson ?? null);
    const next = change(readWardrobe(stored));
    await tx.user.update({
      where: { id: userId },
      data: { uiPrefsJson: mergeWardrobe(stored, next) as Prisma.InputJsonValue },
    });
    return next;
  });
}

async function countMealDays(userId: string, start: string, end: string): Promise<number> {
  const rows = await prisma.mealEntry.groupBy({
    by: ["date"],
    where: { userId, date: { gte: start, lte: end } },
  });
  return rows.length;
}

async function countWaterHabitDays(userId: string, start: string, end: string): Promise<number> {
  const rows = await prisma.waterEntry.groupBy({
    by: ["date"],
    where: { userId, date: { gte: start, lte: end } },
    _sum: { ml: true },
  });
  return rows.filter((row) => (row._sum.ml ?? 0) >= WATER_HABIT_DAY_ML).length;
}

/** Завершённые тренировки за всё время. Вес пользователя в рост не входит. */
async function countCompletedWorkouts(userId: string): Promise<number> {
  return prisma.workoutSession.count({
    where: { userId, endedAt: { not: null } },
  });
}

/** Те же критерии, что у значка gym_first: сессия закрыта и есть настоящий подход. */
async function countQualifyingWorkouts(userId: string, start: string, end: string): Promise<number> {
  const sessions = await prisma.workoutSession.findMany({
    where: { userId, date: { gte: start, lte: end }, endedAt: { not: null } },
    select: {
      exercises: {
        select: {
          sets: {
            select: {
              completed: true,
              setType: true,
              reps: true,
              distanceKm: true,
              durationSec: true,
            },
          },
        },
      },
    },
  });
  return sessions.filter((session) =>
    sessionQualifiesForGymReward(
      true,
      session.exercises.flatMap((exercise) => exercise.sets),
    ),
  ).length;
}

async function hasEarlybirdMeal(userId: string, timeZone: string): Promise<boolean> {
  const rows = await prisma.mealEntry.findMany({
    where: { userId },
    select: { eatenAt: true, createdAt: true },
  });
  return rows.some((row) => isEarlybirdMeal(row, timeZone));
}

async function countBarcodeMeals(userId: string): Promise<number> {
  return prisma.mealEntry.count({
    where: {
      userId,
      AND: [{ barcode: { not: null } }, { NOT: { barcode: "" } }],
    },
  });
}

async function loadView(userId: string, now = new Date(), persist = false): Promise<WardrobeView> {
  const badgeKeys = OUTFIT_DEFS.flatMap((def) => (def.rule.kind === "badge" ? [def.rule.badgeKey] : []));
  const sakhalinKeys = baseItems("sakhalin").map((item) => item.key);
  const seenKeys = [
    ...OUTFIT_DEFS.map((def) => outfitSeenKey(def.id)),
    ...SECRET_OUTFIT_IDS.map((id) => outfitSeenKey(id)),
    ...HOLIDAY_OUTFIT_IDS.map((id) => outfitSeenKey(id)),
  ];

  const [user, badges, openedChests, rewards, seenRows] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { timezone: true, uiPrefsJson: true },
    }),
    prisma.userBadge.findMany({
      where: { userId, badgeKey: { in: badgeKeys } },
      select: { badgeKey: true },
    }),
    prisma.leafChest.count({ where: { userId, openedAt: { not: null } } }),
    prisma.userReward.findMany({
      where: { userId, rewardKey: { in: sakhalinKeys } },
      select: { rewardKey: true },
      distinct: ["rewardKey"],
    }),
    prisma.userRewardSeen.findMany({
      where: { userId, rewardKey: { in: seenKeys } },
      select: { rewardKey: true },
    }),
  ]);

  const timeZone = wardrobeTimeZone(user?.timezone);
  const today = localDateKey(now, timeZone);
  const dedmoroz = seasonWindow("dedmoroz", today);
  const skier = seasonWindow("skier", today);
  const rain = seasonWindow("rain", today);

  const [dedmorozMealDays, skierWorkouts, rainWaterDays] = await Promise.all([
    dedmoroz.active ? countMealDays(userId, dedmoroz.start, dedmoroz.end) : Promise.resolve(0),
    skier.active ? countQualifyingWorkouts(userId, skier.start, skier.end) : Promise.resolve(0),
    rain.active ? countWaterHabitDays(userId, rain.start, rain.end) : Promise.resolve(0),
  ]);

  let prefs = readWardrobe(user?.uiPrefsJson);
  const facts: WardrobeFacts = {
    timeZone,
    badgeKeys: badges.map((row) => row.badgeKey),
    openedChests,
    sakhalinBaseOwned: rewards.length,
    dedmorozMealDays,
    skierWorkouts,
    rainWaterDays,
    earned: prefs.earned,
  };

  const birthday = readBirthday(user?.uiPrefsJson);
  const holidayDue = holidayIdsForDate(today, birthday).filter((id) => !prefs.earned[id]);
  const [earlyHit, barcodeCount, streak, completedWorkouts, mealToday] = await Promise.all([
    prefs.earned.earlybird ? Promise.resolve(false) : hasEarlybirdMeal(userId, timeZone),
    prefs.earned.cashier ? Promise.resolve(0) : countBarcodeMeals(userId),
    buildStreakPayload(userId, today),
    countCompletedWorkouts(userId),
    holidayDue.length === 0
      ? Promise.resolve(null)
      : prisma.mealEntry.findFirst({
          where: { userId, date: today },
          select: { id: true },
        }),
  ]);

  const earn: Partial<Record<MascotOutfitId | SecretOutfitId | HolidayOutfitId, string>> = {
    ...seasonalEarnUpdates(facts, now),
    ...holidayEarnUpdates({
      today,
      birthday,
      birthdayChangedOn: readBirthdayChangedOn(user?.uiPrefsJson),
      hasMealOnDate: Boolean(mealToday),
      earned: prefs.earned,
    }),
  };
  if (earlyHit) earn.earlybird = today;
  if (!prefs.earned.cashier && cashierUnlocked(barcodeCount)) earn.cashier = today;

  const shown = shownGrowthStage(
    growthPoints(streak.daysLoggedTotal, completedWorkouts),
    prefs.growthStage,
  );
  const stageUp = stageRank(shown) > stageRank(prefs.growthStage);
  if (persist && (Object.keys(earn).length > 0 || stageUp)) {
    prefs = await writePrefs(userId, (current) => ({
      ...current,
      earned: { ...current.earned, ...earn },
      growthStage: shown,
    }));
    facts.earned = prefs.earned;
  }

  const seenIds = new Set<string>();
  for (const row of seenRows) {
    const id = row.rewardKey.startsWith("outfit:") ? row.rewardKey.slice("outfit:".length) : "";
    if (isIllustratedOutfitId(id)) seenIds.add(id);
  }

  return buildWardrobeView({
    facts,
    now,
    equipped: prefs.equipped,
    seenIds,
    totalDays: streak.daysLoggedTotal,
    completedWorkouts,
    scene: prefs.scene,
    growthStage: prefs.growthStage,
    justAdvanced: stageUp,
  });
}

export async function GET() {
  try {
    const { session, response } = await requireSession();
    if (response) return response;
    return NextResponse.json(await loadView(session.user.id));
  } catch (error) {
    console.error("GET /api/wardrobe", error);
    return NextResponse.json({ error: "Не удалось открыть гардероб" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { session, response } = await requireSession();
    if (response) return response;

    let body: { equipped?: unknown; scene?: unknown };
    try {
      body = (await request.json()) as { equipped?: unknown; scene?: unknown };
    } catch {
      return NextResponse.json({ error: "Не понял запрос" }, { status: 400 });
    }
    const hasEquip = Object.prototype.hasOwnProperty.call(body, "equipped");
    const hasScene = Object.prototype.hasOwnProperty.call(body, "scene");
    if (!hasEquip && !hasScene) {
      return NextResponse.json({ error: "Не понял запрос" }, { status: 400 });
    }

    const equipped = hasEquip ? parseEquipped(body.equipped) : null;
    if (hasEquip) {
      const explicit =
        body.equipped === "auto" ||
        body.equipped === "default" ||
        isIllustratedOutfitId(typeof body.equipped === "string" ? body.equipped : "");
      if (!explicit || (body.equipped !== "auto" && body.equipped !== "default" && equipped === "auto")) {
        return NextResponse.json({ error: "Не понял, какой наряд надеть" }, { status: 400 });
      }
    }
    const scene = hasScene ? parseSceneChoice(body.scene) : null;
    if (hasScene && !scene) {
      return NextResponse.json({ error: "Не понял, какую сцену поставить" }, { status: 400 });
    }

    const view = await loadView(session.user.id, new Date(), true);
    if (equipped && !canEquip(view, equipped)) {
      return NextResponse.json({ error: "Этот наряд ещё не получен" }, { status: 403 });
    }
    if (scene && scene !== "auto" && scene !== "off" && !view.scene.unlocked.includes(scene)) {
      return NextResponse.json({ error: "Эта сцена ещё закрыта" }, { status: 403 });
    }
    if ((equipped && view.equipped !== equipped) || (scene && view.scene.choice !== scene)) {
      await writePrefs(session.user.id, (current) => ({
        ...current,
        ...(equipped ? { equipped } : {}),
        ...(scene ? { scene } : {}),
      }));
    }
    return NextResponse.json(await loadView(session.user.id));
  } catch (error) {
    console.error("PUT /api/wardrobe", error);
    return NextResponse.json({ error: "Не удалось сохранить наряд" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireSession();
    if (response) return response;

    let body: { seen?: unknown; secret?: unknown; claim?: unknown };
    try {
      body = (await request.json()) as { seen?: unknown; secret?: unknown; claim?: unknown };
    } catch {
      return NextResponse.json({ error: "Не понял запрос" }, { status: 400 });
    }
    if (body.claim === true) {
      return NextResponse.json(await loadView(session.user.id, new Date(), true));
    }

    if (body.secret != null) {
      if (body.secret !== "beloved") {
        return NextResponse.json({ error: "Не понял секрет" }, { status: 400 });
      }
      const user = await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { timezone: true },
      });
      const today = localDateKey(new Date(), wardrobeTimeZone(user?.timezone));
      await writePrefs(session.user.id, (current) => {
        const granted = grantSecret(current.earned, "beloved", today);
        return { ...current, earned: granted.earned };
      });
      return NextResponse.json(await loadView(session.user.id));
    }

    const ids = Array.isArray(body.seen)
      ? [
          ...new Set(
            body.seen.filter(
              (id): id is MascotOutfitId | SecretOutfitId | HolidayOutfitId =>
                typeof id === "string" && isIllustratedOutfitId(id),
            ),
          ),
        ]
      : [];
    if (ids.length === 0) {
      return NextResponse.json({ error: "Нечего отмечать" }, { status: 400 });
    }
    await prisma.$transaction(
      ids.slice(0, OUTFIT_DEFS.length + SECRET_OUTFIT_IDS.length + HOLIDAY_OUTFIT_IDS.length).map((id) =>
        prisma.userRewardSeen.upsert({
          where: { userId_rewardKey: { userId: session.user.id, rewardKey: outfitSeenKey(id) } },
          create: { userId: session.user.id, rewardKey: outfitSeenKey(id) },
          update: {},
        }),
      ),
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("POST /api/wardrobe", error);
    return NextResponse.json({ error: "Не удалось отметить наряд" }, { status: 500 });
  }
}
