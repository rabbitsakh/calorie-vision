import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";
import { updateUserUiPrefs } from "@/lib/ui-prefs-lock";
import { readGamificationQuietFromUiPrefs } from "@/lib/gamification-quiet";
import { shouldReveal } from "@/lib/reveal-ui";
import {
  mergeUiPrefs,
  parseThemeChoice,
  readAutoSaveConfidentFromUiPrefs,
  readHapticsFromUiPrefs,
  readHideNumbersFromUiPrefs,
  readReduceMotionFromUiPrefs,
  readRevealAllFromUiPrefs,
  readRevealedFlag,
  readThemeFromUiPrefs,
} from "@/lib/ui-prefs";
import {
  mergeWaterPresetsIntoUiPrefs,
  readWaterPresetsFromUiPrefs,
  validateWaterPresets,
} from "@/lib/water-presets";

export const dynamic = "force-dynamic";

async function loadRevealFacts(userId: string) {
  const [mealDays, completedWorkouts, collectionItems, openedChests, leaves] = await Promise.all([
    prisma.mealEntry.findMany({
      where: { userId },
      select: { date: true },
      distinct: ["date"],
    }),
    prisma.workoutSession.count({ where: { userId, endedAt: { not: null } } }),
    prisma.userReward.count({ where: { userId } }),
    prisma.leafChest.count({ where: { userId, openedAt: { not: null } } }),
    prisma.leafSpark.count({ where: { userId } }),
  ]);
  return {
    daysWithEntries: mealDays.length,
    completedWorkouts,
    collectionItems,
    openedChests,
    hasLeaf: leaves > 0,
    activeDays: mealDays.length,
  };
}

function revealPayload(json: unknown, facts: Awaited<ReturnType<typeof loadRevealFacts>>) {
  const revealAll = readRevealAllFromUiPrefs(json);
  const revealedGym = readRevealedFlag(json, "revealedGym");
  const revealedQuests = readRevealedFlag(json, "revealedQuests");
  const revealedWardrobe = readRevealedFlag(json, "revealedWardrobe");
  return {
    hideNumbers: readHideNumbersFromUiPrefs(json),
    revealAll,
    revealedGym,
    revealedQuests,
    revealedWardrobe,
    revealFacts: facts,
    reveal: shouldReveal({
      ...facts,
      revealAll: revealAll === true,
      revealedGym,
      revealedQuests,
      revealedWardrobe,
    }),
  };
}

export async function GET() {
  try {
    const { session, response } = await requireSession();
    if (response) return response;

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { uiPrefsJson: true },
    });
    const facts = await loadRevealFacts(session.user.id);
    return NextResponse.json({
      waterPresetsMl: readWaterPresetsFromUiPrefs(user?.uiPrefsJson),
      theme: readThemeFromUiPrefs(user?.uiPrefsJson),
      haptics: readHapticsFromUiPrefs(user?.uiPrefsJson),
      reduceMotion: readReduceMotionFromUiPrefs(user?.uiPrefsJson),
      gamificationQuiet: readGamificationQuietFromUiPrefs(user?.uiPrefsJson),
      autoSaveConfident: readAutoSaveConfidentFromUiPrefs(user?.uiPrefsJson),
      ...revealPayload(user?.uiPrefsJson, facts),
    });
  } catch (error) {
    console.error("GET /api/ui-prefs", error);
    return NextResponse.json({ error: "Не удалось прочитать настройки" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { session, response } = await requireSession();
    if (response) return response;

    const body = (await request.json()) as {
      waterPresetsMl?: unknown;
      theme?: unknown;
      haptics?: unknown;
      reduceMotion?: unknown;
      gamificationQuiet?: unknown;
      autoSaveConfident?: unknown;
      hideNumbers?: unknown;
      revealAll?: unknown;
      revealedGym?: unknown;
      revealedQuests?: unknown;
      revealedWardrobe?: unknown;
    };
    const hasWater = "waterPresetsMl" in body;
    const hasTheme = "theme" in body;
    const hasHaptics = "haptics" in body;
    const hasMotion = "reduceMotion" in body;
    const hasQuiet = "gamificationQuiet" in body;
    const hasAutoSave = "autoSaveConfident" in body;
    const hasHide = "hideNumbers" in body;
    const hasRevealAll = "revealAll" in body;
    const hasRevealedGym = "revealedGym" in body;
    const hasRevealedQuests = "revealedQuests" in body;
    const hasRevealedWardrobe = "revealedWardrobe" in body;
    if (
      !hasWater &&
      !hasTheme &&
      !hasHaptics &&
      !hasMotion &&
      !hasQuiet &&
      !hasAutoSave &&
      !hasHide &&
      !hasRevealAll &&
      !hasRevealedGym &&
      !hasRevealedQuests &&
      !hasRevealedWardrobe
    ) {
      return NextResponse.json({ error: "Нет настроек для сохранения" }, { status: 400 });
    }

    let presets: number[] | null = null;
    if (hasWater) {
      const parsed = validateWaterPresets(body.waterPresetsMl);
      if (!parsed.ok) {
        return NextResponse.json({ error: parsed.error }, { status: 400 });
      }
      presets = parsed.presets;
    }
    const theme = hasTheme ? parseThemeChoice(body.theme) : null;
    if (hasTheme && !theme) {
      return NextResponse.json({ error: "Тема: системная, светлая или тёмная" }, { status: 400 });
    }
    if (hasHaptics && typeof body.haptics !== "boolean") {
      return NextResponse.json({ error: "Вибрация: да или нет" }, { status: 400 });
    }
    if (hasMotion && typeof body.reduceMotion !== "boolean") {
      return NextResponse.json({ error: "Движение: да или нет" }, { status: 400 });
    }
    if (hasQuiet && typeof body.gamificationQuiet !== "boolean") {
      return NextResponse.json({ error: "Тихий режим: да или нет" }, { status: 400 });
    }
    if (hasAutoSave && typeof body.autoSaveConfident !== "boolean") {
      return NextResponse.json({ error: "Автосохранение: да или нет" }, { status: 400 });
    }
    if (hasHide && typeof body.hideNumbers !== "boolean") {
      return NextResponse.json({ error: "Без цифр: да или нет" }, { status: 400 });
    }
    if (hasRevealAll && typeof body.revealAll !== "boolean") {
      return NextResponse.json({ error: "Показать всё: да или нет" }, { status: 400 });
    }
    for (const [flag, value] of [
      [hasRevealedGym, body.revealedGym],
      [hasRevealedQuests, body.revealedQuests],
      [hasRevealedWardrobe, body.revealedWardrobe],
    ] as const) {
      if (flag && typeof value !== "boolean") {
        return NextResponse.json({ error: "Раздел: да или нет" }, { status: 400 });
      }
    }

    const patch = await updateUserUiPrefs(session.user.id, (current) => {
      const withWater = hasWater && presets
        ? mergeWaterPresetsIntoUiPrefs(current, presets)
        : hasWater
          ? mergeWaterPresetsIntoUiPrefs(current, [])
          : current;
      return {
        next: mergeUiPrefs(withWater, {
          theme: theme ?? undefined,
          haptics: hasHaptics ? (body.haptics as boolean) : undefined,
          reduceMotion: hasMotion ? (body.reduceMotion as boolean) : undefined,
          gamificationQuiet: hasQuiet ? (body.gamificationQuiet as boolean) : undefined,
          autoSaveConfident: hasAutoSave ? (body.autoSaveConfident as boolean) : undefined,
          hideNumbers: hasHide ? (body.hideNumbers as boolean) : undefined,
          revealAll: hasRevealAll ? (body.revealAll as boolean) : undefined,
          revealedGym: hasRevealedGym ? (body.revealedGym as boolean) : undefined,
          revealedQuests: hasRevealedQuests ? (body.revealedQuests as boolean) : undefined,
          revealedWardrobe: hasRevealedWardrobe ? (body.revealedWardrobe as boolean) : undefined,
        }),
      };
    });
    if ("error" in patch) {
      return NextResponse.json({ error: patch.error }, { status: patch.status });
    }
    const next = patch.next;
    const facts = await loadRevealFacts(session.user.id);
    return NextResponse.json({
      waterPresetsMl: readWaterPresetsFromUiPrefs(next),
      theme: readThemeFromUiPrefs(next),
      haptics: readHapticsFromUiPrefs(next),
      reduceMotion: readReduceMotionFromUiPrefs(next),
      gamificationQuiet: readGamificationQuietFromUiPrefs(next),
      autoSaveConfident: readAutoSaveConfidentFromUiPrefs(next),
      ...revealPayload(next, facts),
    });
  } catch (error) {
    console.error("PUT /api/ui-prefs", error);
    return NextResponse.json({ error: "Не удалось сохранить настройки" }, { status: 500 });
  }
}
