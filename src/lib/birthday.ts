/**
 * День и месяц рождения лежат в User.uiPrefsJson.birthday = "MM-DD".
 * Год в схеме не трогаем: там только birthYear.
 * 29 февраля в невисокосный год отмечается 28 февраля, в хранилище остаётся 02-29.
 */

const MONTH_DAYS = [0, 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

export function parseBirthday(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(raw)) return null;
  const month = Number(raw.slice(0, 2));
  const day = Number(raw.slice(3, 5));
  const max = MONTH_DAYS[month] ?? 0;
  if (day < 1 || day > max) return null;
  return raw;
}

export function readBirthday(json: unknown): string | null {
  if (!json || typeof json !== "object" || Array.isArray(json)) return null;
  return parseBirthday((json as { birthday?: unknown }).birthday);
}

/** Дата смены дня рождения (YYYY-MM-DD). В этот день праздничная вещь не выдаётся. */
export function readBirthdayChangedOn(json: unknown): string | null {
  if (!json || typeof json !== "object" || Array.isArray(json)) return null;
  const value = (json as { birthdayChangedOn?: unknown }).birthdayChangedOn;
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

/** null стирает ключ. Остальные поля JSON, включая гардероб, остаются. */
export function mergeBirthday(json: unknown, birthday: string | null): Record<string, unknown> {
  const base =
    json && typeof json === "object" && !Array.isArray(json)
      ? { ...(json as Record<string, unknown>) }
      : {};
  if (birthday) base.birthday = birthday;
  else delete base.birthday;
  return base;
}

function leapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Какой MM-DD считать днём рождения в этом году. */
export function observedBirthdayMonthDay(birthday: string, year: number): string {
  if (birthday === "02-29" && !leapYear(year)) return "02-28";
  return birthday;
}
