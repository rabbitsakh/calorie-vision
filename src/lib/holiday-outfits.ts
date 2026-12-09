/**
 * Праздничные вещи гардероба. Дата — localDateKey человека (YYYY-MM-DD).
 * Вещь пишется в wardrobe.earned один раз и после этого надевается в любой день.
 */

import { observedBirthdayMonthDay, parseBirthday } from "@/lib/birthday";
import type { HolidayOutfitId } from "@/lib/mascot-skin";

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

const FIXED_HOLIDAYS: Record<string, HolidayOutfitId> = {
  "12-31": "newyear",
  "01-01": "newyear",
  "02-23": "feb23",
  "03-08": "march8",
  "10-31": "halloween",
};

/** Праздники этой даты. День рождения добавляется, только если MM-DD уже указан. */
export function holidayIdsForDate(dateKey: string, birthday: string | null): HolidayOutfitId[] {
  if (!DATE_KEY.test(dateKey)) return [];
  const monthDay = dateKey.slice(5);
  const ids: HolidayOutfitId[] = [];
  const fixed = FIXED_HOLIDAYS[monthDay];
  if (fixed) ids.push(fixed);
  const parsed = birthday ? parseBirthday(birthday) : null;
  if (parsed) {
    const year = Number(dateKey.slice(0, 4));
    if (observedBirthdayMonthDay(parsed, year) === monthDay) ids.push("birthday");
  }
  return ids;
}

/**
 * Что дописать в earned. Уже выданное не трогаем.
 * Без записи еды на эту дату — пусто.
 */
export function holidayEarnUpdates(input: {
  today: string;
  birthday: string | null;
  /** Если совпадает с today, день рождения в этот день не выдаём. */
  birthdayChangedOn?: string | null;
  hasMealOnDate: boolean;
  earned: Partial<Record<string, string | undefined>>;
}): Partial<Record<HolidayOutfitId, string>> {
  if (!input.hasMealOnDate) return {};
  const updates: Partial<Record<HolidayOutfitId, string>> = {};
  for (const id of holidayIdsForDate(input.today, input.birthday)) {
    if (input.earned[id]) continue;
    if (id === "birthday" && input.birthdayChangedOn === input.today) continue;
    updates[id] = input.today;
  }
  return updates;
}
