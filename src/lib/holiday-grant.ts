/**
 * Выдача праздничной вещи сразу после записи еды.
 * Сбой здесь не должен ломать сохранение блюда: ошибка только в лог.
 */

import { Prisma } from "@prisma/client";
import { readBirthday, readBirthdayChangedOn } from "@/lib/birthday";
import { toDateKeyTz } from "@/lib/dates";
import { holidayEarnUpdates } from "@/lib/holiday-outfits";
import { prisma } from "@/lib/prisma";
import { mergeWardrobe, parseStoredJson, readWardrobe } from "@/lib/wardrobe-store";

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

export async function grantHolidayOutfitsForMealDate(userId: string, mealDate: string): Promise<void> {
  try {
    if (!DATE_KEY.test(mealDate)) return;
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { uiPrefsJson: true, timezone: true },
    });
    const today = toDateKeyTz(new Date(), user?.timezone ?? null);
    if (mealDate !== today) return;
    const stored = parseStoredJson(user?.uiPrefsJson ?? null);
    const preview = holidayEarnUpdates({
      today: mealDate,
      birthday: readBirthday(stored),
      birthdayChangedOn: readBirthdayChangedOn(stored),
      hasMealOnDate: true,
      earned: readWardrobe(stored).earned,
    });
    if (Object.keys(preview).length === 0) return;

    await prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRawUnsafe<Array<{ uiPrefsJson: unknown }>>(
        "SELECT uiPrefsJson FROM `User` WHERE id = ? FOR UPDATE",
        userId,
      );
      const fresh = parseStoredJson(rows[0]?.uiPrefsJson ?? null);
      const current = readWardrobe(fresh);
      const updates = holidayEarnUpdates({
        today: mealDate,
        birthday: readBirthday(fresh),
        birthdayChangedOn: readBirthdayChangedOn(fresh),
        hasMealOnDate: true,
        earned: current.earned,
      });
      if (Object.keys(updates).length === 0) return;
      await tx.user.update({
        where: { id: userId },
        data: {
          uiPrefsJson: mergeWardrobe(fresh, {
            ...current,
            earned: { ...current.earned, ...updates },
          }) as Prisma.InputJsonValue,
        },
      });
    });
  } catch (error) {
    console.error("holiday outfit grant", error);
  }
}
