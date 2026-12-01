import { formatKcalCount } from "@/lib/day-card";

/**
 * Тонкая обёртка для новых карточек.
 * Волна «Без цифр» подменит показ здесь, не размазывая сырые числа по JSX.
 */
export function formatEnergyKcal(value: number): string {
  return formatKcalCount(value);
}
