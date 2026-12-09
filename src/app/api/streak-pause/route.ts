import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";
import { updateUserUiPrefs } from "@/lib/ui-prefs-lock";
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
      select: { timezone: true },
    });
    const today = todayFor(user?.timezone ?? null);
    if (body.action !== "end" && body.action !== "start") {
      return NextResponse.json({ error: "Нужно действие: начать или завершить" }, { status: 400 });
    }

    const patch = await updateUserUiPrefs(session.user.id, (current) => {
      const existing = readStreakPauses(current);
      if (body.action === "end") {
        const finished = finishStreakPause(existing, today);
        if (!finished.ok) return { error: finished.error, status: 400 };
        return { next: mergeUiPrefs(current, { streakPauses: finished.pauses }) };
      }
      const planned = planStreakPause({
        existing,
        start: typeof body.start === "string" ? body.start : "",
        end: typeof body.end === "string" ? body.end : "",
        reason: body.reason,
        today,
        createdAt: new Date().toISOString(),
      });
      if (!planned.ok) return { error: planned.error, status: 400 };
      return { next: mergeUiPrefs(current, { streakPauses: [...existing, planned.pause] }) };
    });
    if ("error" in patch) {
      return NextResponse.json({ error: patch.error }, { status: patch.status });
    }
    const pauses = readStreakPauses(patch.next);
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
