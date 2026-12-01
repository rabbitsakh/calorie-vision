import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireSession } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";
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

    const body = (await request.json()) as { waterPresetsMl?: unknown };
    const parsed = validateWaterPresets(body.waterPresetsMl);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const current = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { uiPrefsJson: true },
    });
    const next = mergeWaterPresetsIntoUiPrefs(current?.uiPrefsJson, parsed.presets);
    await prisma.user.update({
      where: { id: session.user.id },
      data: { uiPrefsJson: next as Prisma.InputJsonValue },
    });
    return NextResponse.json({ waterPresetsMl: parsed.presets.length > 0 ? parsed.presets : null });
  } catch (error) {
    console.error("PUT /api/ui-prefs", error);
    return NextResponse.json({ error: "Не удалось сохранить настройки" }, { status: 500 });
  }
}
