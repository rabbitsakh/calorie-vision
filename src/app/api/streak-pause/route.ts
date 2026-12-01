import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireSession } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";
import { toDateKeyTz } from "@/lib/dates";
import {
  finishStreakPause,
  pauseView,
  planStreakPause,
  readStreakPauses,
} from "@/lib/streak-pause";
import { mergeUiPrefs } from "@/lib/ui-prefs";

export const dynamic = "force-dynamic";

function todayFor(timezone: string | null): string {
  return toDateKeyTz(new Date(), timezone);
}

export async function GET() {
  try {
    const { session, response } = await requireSession();
    if (response) return response;
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { timezone: true, uiPrefsJson: true },
    });
    const pauses = readStreakPauses(user?.uiPrefsJson);
    const today = todayFor(user?.timezone ?? null);
    return NextResponse.json({
      today,
      pauses,
      pause: pauseView(pauses, today, 0),
    });
  } catch (error) {
    console.error("GET /api/streak-pause", error);
    return NextResponse.json({ error: "Не удалось прочитать паузу" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireSession();
    if (response) return response;
    const body = (await request.json()) as {
      action?: unknown;
      start?: unknown;
      end?: unknown;
      reason?: unknown;
    };
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { timezone: true, uiPrefsJson: true },
    });
    const today = todayFor(user?.timezone ?? null);
    const existing = readStreakPauses(user?.uiPrefsJson);
    let pauses = existing;

    if (body.action === "end") {
      const finished = finishStreakPause(existing, today);
      if (!finished.ok) {
        return NextResponse.json({ error: finished.error }, { status: 400 });
      }
      pauses = finished.pauses;
    } else if (body.action === "start") {
      const planned = planStreakPause({
        existing,
        start: typeof body.start === "string" ? body.start : "",
        end: typeof body.end === "string" ? body.end : "",
        reason: body.reason,
        today,
        createdAt: new Date().toISOString(),
      });
      if (!planned.ok) {
        return NextResponse.json({ error: planned.error }, { status: 400 });
      }
      pauses = [...existing, planned.pause];
    } else {
      return NextResponse.json({ error: "Нужно действие: начать или завершить" }, { status: 400 });
    }

    const next = mergeUiPrefs(user?.uiPrefsJson, { streakPauses: pauses });
    await prisma.user.update({
      where: { id: session.user.id },
      data: { uiPrefsJson: next as Prisma.InputJsonValue },
    });
    return NextResponse.json({
      today,
      pauses,
      pause: pauseView(pauses, today, 0),
    });
  } catch (error) {
    console.error("POST /api/streak-pause", error);
    return NextResponse.json({ error: "Не удалось сохранить паузу" }, { status: 500 });
  }
}
