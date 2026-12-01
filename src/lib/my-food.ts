/** Поиск и порядок вкладки «Недавнее» в листе «Моё». */

export type RecentFoodLike = {
  name?: string;
  dishName?: string;
  count?: number;
  eatenAt?: string | null;
  createdAt?: string | null;
};

export function foodDisplayName(item: { name?: string; dishName?: string }): string {
  return (item.dishName ?? item.name ?? "").trim();
}

export function normalizeFoodQuery(query: string): string {
  return query.trim().toLocaleLowerCase("ru");
}

export function foodNameMatches(name: string, query: string): boolean {
  const needle = normalizeFoodQuery(query);
  if (!needle) return true;
  return name.trim().toLocaleLowerCase("ru").includes(needle);
}

export function filterFoodsByName<T extends { name?: string; dishName?: string }>(
  items: readonly T[],
  query: string,
): T[] {
  const needle = normalizeFoodQuery(query);
  if (!needle) return [...items];
  return items.filter((item) => foodNameMatches(foodDisplayName(item), needle));
}

function recentStamp(item: RecentFoodLike): number {
  const raw = item.eatenAt ?? item.createdAt;
  if (!raw) return 0;
  const time = new Date(raw).getTime();
  return Number.isFinite(time) ? time : 0;
}

/** Сначала недавно съеденное, затем более частое, затем название. */
export function sortRecentFoods<T extends RecentFoodLike>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => {
    const byTime = recentStamp(b) - recentStamp(a);
    if (byTime !== 0) return byTime;
    const byCount = (b.count ?? 0) - (a.count ?? 0);
    if (byCount !== 0) return byCount;
    return foodDisplayName(a).localeCompare(foodDisplayName(b), "ru");
  });
}
