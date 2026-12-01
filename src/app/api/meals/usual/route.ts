import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth-session";
import { shiftDateKey, toDateKeyTz } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { usualMealAt, usualMealChipText } from "@/lib/usual-meal";

export const dynamic = "force-dynamic";

/** Привычное блюдо на этот час и день недели. Нет трёх попаданий — пустой ответ. */
export async function GET() {
  try {
    const { session, response } = await requireSession();
    if (response) return response;

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { timezone: true },
    });
    const now = new Date();
    const today = toDateKeyTz(now, user?.timezone);
    const start = shiftDateKey(today, -28);
    const entries = await prisma.mealEntry.findMany({
      where: { userId: session.user.id, date: { gte: start, lte: today } },
      select: {
        dishName: true,
        calories: true,
        protein: true,
        fat: true,
        carbs: true,
        fiber: true,
        sugar: true,
        portionGrams: true,
        eatenAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: 400,
    });

    const suggestion = usualMealAt(
      entries.map((entry) => ({
        name: entry.dishName,
        eatenAt: entry.eatenAt ?? entry.createdAt,
        calories: entry.calories,
        protein: entry.protein,
        fat: entry.fat,
        carbs: entry.carbs,
        fiber: entry.fiber,
        sugar: entry.sugar,
        portionGrams: entry.portionGrams,
      })),
      now,
      user?.timezone,
    );

    return NextResponse.json({
      suggestion: suggestion
        ? { ...suggestion, text: usualMealChipText(suggestion) }
        : null,
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Не удалось подобрать привычное блюдо" }, { status: 500 });
  }
}
