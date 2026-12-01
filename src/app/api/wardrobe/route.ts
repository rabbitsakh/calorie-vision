import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireSession } from "@/lib/auth-session";
import { baseItems } from "@/lib/collection-sets";
import { sessionQualifiesForGymReward } from "@/lib/gym-rewards";
import { OUTFIT_DEFS, outfitSeenKey } from "@/lib/mascot-outfits";
import { isMascotOutfitId, type MascotOutfitId } from "@/lib/mascot-skin";
import { prisma } from "@/lib/prisma";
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

async function loadView(userId: string, now = new Date()): Promise<WardrobeView> {
  const badgeKeys = OUTFIT_DEFS.flatMap((def) => (def.rule.kind === "badge" ? [def.rule.badgeKey] : []));
  const sakhalinKeys = baseItems("sakhalin").map((item) => item.key);
  const seenKeys = OUTFIT_DEFS.map((def) => outfitSeenKey(def.id));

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

  const earn = seasonalEarnUpdates(facts, now);
  if (Object.keys(earn).length > 0) {
    prefs = await writePrefs(userId, (current) => ({
      equipped: current.equipped,
      earned: { ...current.earned, ...earn },
    }));
    facts.earned = prefs.earned;
  }

  const seenIds = new Set<string>();
  for (const row of seenRows) {
    const id = row.rewardKey.startsWith("outfit:") ? row.rewardKey.slice("outfit:".length) : "";
    if (isMascotOutfitId(id)) seenIds.add(id);
  }

  return buildWardrobeView({ facts, now, equipped: prefs.equipped, seenIds });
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

    let body: { equipped?: unknown };
    try {
      body = (await request.json()) as { equipped?: unknown };
    } catch {
      return NextResponse.json({ error: "Не понял запрос" }, { status: 400 });
    }
    const equipped = parseEquipped(body.equipped);
    const explicit =
      body.equipped === "auto" || body.equipped === "default" || isMascotOutfitId(String(body.equipped ?? ""));
    if (!explicit || (body.equipped !== "auto" && body.equipped !== "default" && equipped === "auto")) {
      return NextResponse.json({ error: "Не понял, какой наряд надеть" }, { status: 400 });
    }
    const view = await loadView(session.user.id);
    if (!canEquip(view, equipped)) {
      return NextResponse.json({ error: "Этот наряд ещё не получен" }, { status: 403 });
    }
    if (view.equipped !== equipped) {
      await writePrefs(session.user.id, (current) => ({ ...current, equipped }));
    }
    return NextResponse.json({ ...view, equipped });
  } catch (error) {
    console.error("PUT /api/wardrobe", error);
    return NextResponse.json({ error: "Не удалось сохранить наряд" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireSession();
    if (response) return response;

    let body: { seen?: unknown };
    try {
      body = (await request.json()) as { seen?: unknown };
    } catch {
      return NextResponse.json({ error: "Не понял запрос" }, { status: 400 });
    }
    const ids = Array.isArray(body.seen)
      ? [...new Set(body.seen.filter((id): id is MascotOutfitId => typeof id === "string" && isMascotOutfitId(id)))]
      : [];
    if (ids.length === 0) {
      return NextResponse.json({ error: "Нечего отмечать" }, { status: 400 });
    }
    await prisma.$transaction(
      ids.slice(0, OUTFIT_DEFS.length).map((id) =>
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
