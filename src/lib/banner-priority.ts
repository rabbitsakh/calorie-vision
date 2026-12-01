/** Один баннер над дневником. Первый живой в этом порядке выигрывает. */
export const BANNER_PRIORITY = [
  "offline",
  "timezone",
  "pending-confirm",
  "fasting",
  "profile",
] as const;

export type BannerId = (typeof BANNER_PRIORITY)[number];

export function pickBanner(active: Partial<Record<BannerId, boolean>>): BannerId | null {
  for (const id of BANNER_PRIORITY) {
    if (active[id]) return id;
  }
  return null;
}

/** Офлайн и чужой часовой пояс важнее утренней карточки. */
export function isUrgentBanner(id: BannerId | null | undefined): boolean {
  return id === "offline" || id === "timezone";
}
