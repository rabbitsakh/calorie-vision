export type GymHubTab = "today" | "history" | "programs";

export const GYM_HUB_TABS: readonly { id: GymHubTab; label: string }[] = [
  { id: "today", label: "Сегодня" },
  { id: "history", label: "История" },
  { id: "programs", label: "Программы" },
];

/** Диплинк тура открывает нужный из трёх разделов. */
export function hubTabForTour(tour: string | null | undefined): GymHubTab | null {
  if (tour === "programs" || tour === "coach") return "programs";
  if (tour === "muscles") return "today";
  return null;
}
