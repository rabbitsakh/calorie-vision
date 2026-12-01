import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth-session";
import { requireDateKey } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { sumWaterMl } from "@/lib/day-facts";
import { loadDisplayedWaterTargetMl } from "@/lib/day-norm-load";
import { normalizeClientRequestId } from "@/lib/meal-request-id";
import { saveRowOnce } from "@/lib/meal-idempotency";
import { parseWaterDrink } from "@/lib/water-drink";

export const dynamic = "force-dynamic";

async function waterTargetForUser(userId: string, date: string): Promise<number> {
  return loadDisplayedWaterTargetMl(userId, date);
}

export async function GET(request: NextRequest) {
  try {
    const { session, response } = await requireSession();
    if (response) return response;

    const date = requireDateKey(request.nextUrl.searchParams.get("date"));
    if (!date) {
      return NextResponse.json({ error: "Укажите date=YYYY-MM-DD" }, { status: 400 });
    }

    const [entries, target] = await Promise.all([
      prisma.waterEntry.findMany({
        where: { userId: session.user.id, date },
        orderBy: { createdAt: "asc" },
      }),
      waterTargetForUser(session.user.id, date),
    ]);

    const totalMl = sumWaterMl(entries);
    return NextResponse.json({ totalMl, target, entries });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Ошибка загрузки" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, response } = await requireSession();
    if (response) return response;

    const body = (await request.json()) as {
      date: string;
      ml: number;
      clientRequestId?: unknown;
      drink?: unknown;
    };
    const date = requireDateKey(body.date);
    if (!date) return NextResponse.json({ error: "Укажите корректную дату" }, { status: 400 });

    const ml = Math.round(body.ml);
    if (!Number.isFinite(ml) || ml <= 0 || ml > 5000) {
      return NextResponse.json({ error: "Укажите объём от 1 до 5000 мл" }, { status: 400 });
    }

    const drink = parseWaterDrink(body.drink);
    if (!drink.ok) return NextResponse.json({ error: drink.error }, { status: 400 });

    const clientRequestId = normalizeClientRequestId(body.clientRequestId);
    const userId = session.user.id;
    const saved = await saveRowOnce({
      clientRequestId,
      findExisting: (key) =>
        prisma.waterEntry.findFirst({ where: { userId, clientRequestId: key } }),
      create: () =>
        prisma.waterEntry.create({
          data: {
            userId,
            date,
            ml,
            ...(clientRequestId ? { clientRequestId } : {}),
            ...(drink.drink ? { drink: drink.drink } : {}),
          },
        }),
    });
    const entryDate = saved.row.date;
    const [all, target] = await Promise.all([
      prisma.waterEntry.findMany({ where: { userId, date: entryDate } }),
      waterTargetForUser(userId, entryDate),
    ]);

    return NextResponse.json({ entry: saved.row, totalMl: sumWaterMl(all), target });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Ошибка сохранения" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { session, response } = await requireSession();
    if (response) return response;

    const body = (await request.json()) as { id: string };
    const existing = await prisma.waterEntry.findFirst({
      where: { id: body.id, userId: session.user.id },
    });
    if (!existing) {
      return NextResponse.json({ ok: true });
    }
    await prisma.waterEntry.deleteMany({
      where: { id: existing.id, userId: session.user.id },
    });
    const [all, target] = await Promise.all([
      prisma.waterEntry.findMany({
        where: { userId: session.user.id, date: existing.date },
      }),
      waterTargetForUser(session.user.id, existing.date),
    ]);

    return NextResponse.json({
      ok: true,
      date: existing.date,
      totalMl: sumWaterMl(all),
      target,
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Ошибка удаления" }, { status: 500 });
  }
}
