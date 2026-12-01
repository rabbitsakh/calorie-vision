import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth-session";
import { toDateKeyTz } from "@/lib/dates";
import { habitHourPrompt, habitMealHours, type HabitMealType } from "@/lib/habit-hour";
import { prisma } from "@/lib/prisma";
import { resolvePushTimezone } from "@/lib/push-reminders";

export const dynamic = "force-dynamic";

const MEALS: HabitMealType[] = ["BREAKFAST", "LUNCH", "DINNER"];

/** Медиана часа завтрака, обеда и ужина за 14 дней. Час сам не меняет. */
export async function GET() {
  try {
    const { session, response } = await requireSession();
    if (response) return response;

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { timezone: true },
    });
    const timeZone = resolvePushTimezone(user?.timezone);
    const now = new Date();
    const fromKey = toDateKeyTz(new Date(now.getTime() - 14 * 86_400_000), timeZone);
    const meals = await prisma.mealEntry.findMany({
      where: {
        userId: session.user.id,
        date: { gte: fromKey },
        mealType: { in: MEALS },
      },
      select: { mealType: true, eatenAt: true, createdAt: true },
      take: 400,
    });
    const suggestions = MEALS.flatMap((mealType) => {
      const hour = habitMealHours({ entries: meals, mealType, timeZone, now });
      if (hour == null) return [];
      return [{ mealType, hour, prompt: habitHourPrompt(mealType, hour) }];
    });
    return NextResponse.json({ suggestions });
  } catch (error) {
    console.error("GET /api/push/habit-hours", error);
    return NextResponse.json({ error: "Не удалось посчитать привычное время" }, { status: 500 });
  }
}
