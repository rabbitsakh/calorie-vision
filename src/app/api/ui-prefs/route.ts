import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireSession } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";
import { readGamificationQuietFromUiPrefs } from "@/lib/gamification-quiet";
import {
  mergeUiPrefs,
  parseThemeChoice,
  readAutoSaveConfidentFromUiPrefs,
  readHapticsFromUiPrefs,
  readReduceMotionFromUiPrefs,
  readThemeFromUiPrefs,
} from "@/lib/ui-prefs";
import {
  mergeWaterPresetsIntoUiPrefs,
  readWaterPresetsFromUiPrefs,
  validateWaterPresets,
} from "@/lib/water-presets";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { session, response } = await requireSession();
    if (response) return response;

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { uiPrefsJson: true },
    });
    return NextResponse.json({
      waterPresetsMl: readWaterPresetsFromUiPrefs(user?.uiPrefsJson),
      theme: readThemeFromUiPrefs(user?.uiPrefsJson),
      haptics: readHapticsFromUiPrefs(user?.uiPrefsJson),
      reduceMotion: readReduceMotionFromUiPrefs(user?.uiPrefsJson),
      gamificationQuiet: readGamificationQuietFromUiPrefs(user?.uiPrefsJson),
      autoSaveConfident: readAutoSaveConfidentFromUiPrefs(user?.uiPrefsJson),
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
    };
    const hasWater = "waterPresetsMl" in body;
    const hasTheme = "theme" in body;
    const hasHaptics = "haptics" in body;
    const hasMotion = "reduceMotion" in body;
    const hasQuiet = "gamificationQuiet" in body;
    const hasAutoSave = "autoSaveConfident" in body;
    if (!hasWater && !hasTheme && !hasHaptics && !hasMotion && !hasQuiet && !hasAutoSave) {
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

    const current = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { uiPrefsJson: true },
    });
    let next = hasWater && presets
      ? mergeWaterPresetsIntoUiPrefs(current?.uiPrefsJson, presets)
      : hasWater
        ? mergeWaterPresetsIntoUiPrefs(current?.uiPrefsJson, [])
        : current?.uiPrefsJson;
    next = mergeUiPrefs(next, {
      theme: theme ?? undefined,
      haptics: hasHaptics ? (body.haptics as boolean) : undefined,
      reduceMotion: hasMotion ? (body.reduceMotion as boolean) : undefined,
      gamificationQuiet: hasQuiet ? (body.gamificationQuiet as boolean) : undefined,
      autoSaveConfident: hasAutoSave ? (body.autoSaveConfident as boolean) : undefined,
    });
    await prisma.user.update({
      where: { id: session.user.id },
      data: { uiPrefsJson: next as Prisma.InputJsonValue },
    });
    return NextResponse.json({
      waterPresetsMl: readWaterPresetsFromUiPrefs(next),
      theme: readThemeFromUiPrefs(next),
      haptics: readHapticsFromUiPrefs(next),
      reduceMotion: readReduceMotionFromUiPrefs(next),
      gamificationQuiet: readGamificationQuietFromUiPrefs(next),
      autoSaveConfident: readAutoSaveConfidentFromUiPrefs(next),
    });
  } catch (error) {
    console.error("PUT /api/ui-prefs", error);
    return NextResponse.json({ error: "Не удалось сохранить настройки" }, { status: 500 });
  }
}
