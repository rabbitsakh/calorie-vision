/** Пустой день: новичку не предлагаем «повторить вчера». Список статичный, без распознавания. */

export const NEWBIE_FOODS = [
  { name: "Овсянка", query: "овсянка на воде 250 г" },
  { name: "Яйцо", query: "яйцо варёное" },
  { name: "Творог", query: "творог 5% 150 г" },
] as const;

export type EmptyDayMode = "newbie" | "no-yesterday" | "copy-yesterday";

/**
 * Вчера есть записи — можно повторить.
 * Записей за всё время нет и вчера пусто — подсказка новичку.
 * Записи были, но вчера пусто — кнопку повтора не показываем.
 * null у общего счётчика — ещё не знаем, повтор не предлагаем.
 */
export function emptyDayMode(input: {
  totalMealEntries: number | null;
  yesterdayHasMeals: boolean;
}): EmptyDayMode {
  if (input.yesterdayHasMeals) return "copy-yesterday";
  if (input.totalMealEntries === 0) return "newbie";
  return "no-yesterday";
}
