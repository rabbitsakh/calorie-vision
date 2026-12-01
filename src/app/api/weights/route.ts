import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth-session";
import { requireDateKey } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { normalizeClientRequestId } from "@/lib/meal-request-id";
import { recordWeightOnce } from "@/lib/weight-idempotency";
import { weightsDiffer } from "@/lib/weight-day-conflict";
import {
  computeWeightChangeKg,
  weightEntryOrderNewestFirst,
  weightEntryOrderOldestFirst,
} from "@/lib/weight-entries";

export const dynamic = "force-dynamic";

function isValidWeight(value: number): boolean {
  return Number.isFinite(value) && value >= 20 && value <= 300;
}

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireSession();
    if (response) {
      return response;
    }

    const limitParam = request.nextUrl.searchParams.get("limit");
    const limit = limitParam ? Math.min(Math.max(Number(limitParam), 1), 100) : 20;

    const [entries, first, current] = await Promise.all([
      prisma.weightEntry.findMany({
        where: { userId: session.user.id },
        orderBy: weightEntryOrderNewestFirst,
        take: limit,
      }),
      prisma.weightEntry.findFirst({
        where: { userId: session.user.id },
        orderBy: weightEntryOrderOldestFirst,
      }),
      prisma.weightEntry.findFirst({
        where: { userId: session.user.id },
        orderBy: weightEntryOrderNewestFirst,
      }),
    ]);

    const changeKg = computeWeightChangeKg(first, current);

    return NextResponse.json({
      entries: entries.map((entry) => ({
        id: entry.id,
        date: entry.date,
        weightKg: entry.weightKg,
        note: entry.note ?? null,
        measuredAt: entry.measuredAt.toISOString(),
        createdAt: entry.createdAt.toISOString(),
      })),
      firstWeightKg: first?.weightKg ?? null,
      firstWeightDate: first?.date ?? null,
      currentWeightKg: current?.weightKg ?? null,
      currentWeightDate: current?.date ?? null,
      weightChangeKg: changeKg,
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Не удалось загрузить вес" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireSession();
    if (response) {
      return response;
    }

    const body = (await request.json()) as {
      date?: string;
      weightKg?: number;
      measuredAt?: string;
      note?: string | null;
      /** Explicit overwrite of an existing same-day entry (Wave T). */
      confirmReplace?: boolean;
      clientRequestId?: unknown;
    };
    const clientRequestId = normalizeClientRequestId(body.clientRequestId);
    const date = requireDateKey(body.date);
    if (!date || !isValidWeight(Number(body.weightKg))) {
      return NextResponse.json({ error: "Укажите дату и вес от 20 до 300 кг" }, { status: 400 });
    }

    const weightKg = Math.round(Number(body.weightKg) * 10) / 10;
    const measuredAtRaw = body.measuredAt ? new Date(body.measuredAt) : new Date();
    const measuredAt = isNaN(measuredAtRaw.getTime()) ? new Date() : measuredAtRaw;
    const note =
      typeof body.note === "string" && body.note.trim()
        ? body.note.trim().slice(0, 200)
        : null;
    const confirmReplace = body.confirmReplace === true;

    if (clientRequestId) {
      const replay = await prisma.weightEntry.findFirst({
        where: { userId: session.user.id, clientRequestId },
      });
      if (replay) {
        return NextResponse.json({
          id: replay.id,
          date: replay.date,
          weightKg: replay.weightKg,
          note: replay.note ?? null,
          measuredAt: replay.measuredAt.toISOString(),
          replaced: false,
        });
      }
    }

    const existing = await prisma.weightEntry.findFirst({
      where: { userId: session.user.id, date },
      orderBy: weightEntryOrderOldestFirst,
    });

    if (existing && weightsDiffer(existing.weightKg, weightKg) && !confirmReplace) {
      return NextResponse.json(
        {
          error: "На этот день уже есть запись веса",
          conflict: {
            id: existing.id,
            date: existing.date,
            weightKg: existing.weightKg,
            measuredAt: existing.measuredAt.toISOString(),
            note: existing.note ?? null,
          },
        },
        { status: 409 },
      );
    }

    const entry = existing
      ? await prisma.weightEntry.update({
          where: { id: existing.id },
          data: {
            weightKg,
            measuredAt,
            note,
            ...(clientRequestId ? { clientRequestId } : {}),
          },
        })
      : (
          await recordWeightOnce({
            clientRequestId,
            findExisting: (key) =>
              prisma.weightEntry.findFirst({
                where: { userId: session.user.id, clientRequestId: key },
              }),
            create: () =>
              prisma.weightEntry.create({
                data: {
                  userId: session.user.id,
                  date,
                  weightKg,
                  measuredAt,
                  note,
                  ...(clientRequestId ? { clientRequestId } : {}),
                },
              }),
          })
        ).entry;

    return NextResponse.json({
      id: entry.id,
      date: entry.date,
      weightKg: entry.weightKg,
      note: entry.note ?? null,
      measuredAt: entry.measuredAt.toISOString(),
      replaced: Boolean(existing),
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Не удалось сохранить вес" }, { status: 500 });
  }
}

// Keep PUT for backward compat (profile API uses it to read weightKg for given date)
export async function PUT(request: NextRequest) {
  try {
    const { session, response } = await requireSession();
    if (response) {
      return response;
    }

    const body = (await request.json()) as { date?: string; weightKg?: number };
    const date = requireDateKey(body.date);
    if (!date || !isValidWeight(Number(body.weightKg))) {
      return NextResponse.json({ error: "Укажите дату и вес от 20 до 300 кг" }, { status: 400 });
    }

    const weightKg = Math.round(Number(body.weightKg) * 10) / 10;
    const existing = await prisma.weightEntry.findFirst({
      where: { userId: session.user.id, date },
      orderBy: weightEntryOrderOldestFirst,
    });

    const entry = existing
      ? await prisma.weightEntry.update({
          where: { id: existing.id },
          data: { weightKg },
        })
      : await prisma.weightEntry.create({
          data: { userId: session.user.id, date, weightKg },
        });

    return NextResponse.json({
      id: entry.id,
      date: entry.date,
      weightKg: entry.weightKg,
      measuredAt: entry.measuredAt.toISOString(),
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Не удалось сохранить вес" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { session, response } = await requireSession();
    if (response) {
      return response;
    }

    const id = request.nextUrl.searchParams.get("id");
    const date = requireDateKey(request.nextUrl.searchParams.get("date"));

    if (id) {
      const entry = await prisma.weightEntry.findFirst({
        where: { id, userId: session.user.id },
      });
      if (!entry) {
        return NextResponse.json({ error: "Запись не найдена" }, { status: 404 });
      }
      await prisma.weightEntry.delete({ where: { id } });
      return NextResponse.json({ ok: true });
    }

    if (date) {
      await prisma.weightEntry.deleteMany({
        where: { userId: session.user.id, date },
      });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Укажите id или date" }, { status: 400 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Не удалось удалить вес" }, { status: 500 });
  }
}
