import type { Metadata } from "next";

/** Экраны за входом и служебные редиректы не индексируются. */
export const APP_SCREEN_ROBOTS: Metadata["robots"] = {
  index: false,
  follow: false,
};

export function appScreenMetadata(): Metadata {
  return { robots: APP_SCREEN_ROBOTS };
}

/** Пути с завершающим слэшем, как на сайте. Публичные сюда не входят. */
export const PRIVATE_APP_PATHS = [
  "/ration/",
  "/collection/",
  "/wardrobe/",
  "/workouts/",
  "/stats/",
  "/profile/",
  "/plan/",
  "/weight/",
  "/assistant/",
  "/login/",
  "/auth/",
  "/admin/",
  "/today/",
  "/me/",
  "/progress/",
  "/diary/",
  "/calendar/",
] as const;

export const PRIVATE_APP_LAYOUTS: Record<(typeof PRIVATE_APP_PATHS)[number], string> = {
  "/ration/": "src/app/ration/layout.tsx",
  "/collection/": "src/app/collection/layout.tsx",
  "/wardrobe/": "src/app/wardrobe/layout.tsx",
  "/workouts/": "src/app/workouts/layout.tsx",
  "/stats/": "src/app/stats/layout.tsx",
  "/profile/": "src/app/profile/layout.tsx",
  "/plan/": "src/app/plan/layout.tsx",
  "/weight/": "src/app/weight/layout.tsx",
  "/assistant/": "src/app/assistant/layout.tsx",
  "/login/": "src/app/login/layout.tsx",
  "/auth/": "src/app/auth/layout.tsx",
  "/admin/": "src/app/admin/layout.tsx",
  "/today/": "src/app/today/layout.tsx",
  "/me/": "src/app/me/layout.tsx",
  "/progress/": "src/app/progress/layout.tsx",
  "/diary/": "src/app/diary/layout.tsx",
  "/calendar/": "src/app/calendar/layout.tsx",
};
