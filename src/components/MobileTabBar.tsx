"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { BottomComposer } from "@/components/BottomComposer";
import { useFoodAddUi } from "@/components/FoodAddHost";
import { NavIcon } from "@/components/NavIcons";
import { saveReveal, useCalmPrefs } from "@/components/use-calm-prefs";
import { APP_NAV, navKeepsDate, showsComposer } from "@/lib/navigation";
import { requestOpenFoodCamera } from "@/lib/open-food-camera";
import { countAllOfflineDrafts } from "@/lib/offline-draft-count";
import { subscribeMealDraftQueue } from "@/lib/meal-draft-queue";
import { subscribeWaterDraftQueue } from "@/lib/water-draft-queue";
import { subscribeWeightDraftQueue } from "@/lib/weight-draft-queue";
import { subscribeDiaryNoteDraftQueue } from "@/lib/diary-note-draft-queue";
import { subscribeLocalWorkoutSessions } from "@/lib/workout-local-session";
import { subscribeWorkoutExerciseDraftQueue } from "@/lib/workout-exercise-draft-queue";
import { subscribeWorkoutSetDraftQueue } from "@/lib/workout-set-draft-queue";
import { subscribeShoppingSyncDraft } from "@/lib/shopping-sync-draft";
import { subscribeAssistantApplyQueue } from "@/lib/assistant-apply-queue";
import { subscribeRewardsDraftQueue } from "@/lib/rewards-draft-queue";
import { withDateQuery } from "@/lib/use-selected-date";

type MobileTabBarProps = {
  date?: string;
  /** Composer (text · photo · +) on «Сегодня» — off on admin shells. */
  showAdd?: boolean;
  /** Превью вне /ration: камера всё равно в центре. */
  camera?: boolean;
};

/**
 * Bottom tab bar — in-flow flex child of `.cv-app-frame` (not position:fixed).
 * Hybrid: four tabs; on «Сегодня» a composer sits above them (text → AI, photo, «+»).
 */
export function MobileTabBar({ date, showAdd = true, camera }: MobileTabBarProps) {
  const pathname = usePathname();
  const { confirmOpen } = useFoodAddUi();
  const [queueCount, setQueueCount] = useState(0);
  const [pressed, setPressed] = useState(false);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const apply = () => {
      const overlap = Math.max(0, window.innerHeight - vv.offsetTop - vv.height);
      // Мелочь от адресной строки не считаем клавиатурой — иначе бар поднимается и наезжает на плашку.
      const inset = overlap > 80 ? Math.round(overlap) : 0;
      document.documentElement.style.setProperty("--keyboard-inset", `${inset}px`);
    };
    apply();
    vv.addEventListener("resize", apply);
    vv.addEventListener("scroll", apply);
    return () => {
      vv.removeEventListener("resize", apply);
      vv.removeEventListener("scroll", apply);
      document.documentElement.style.removeProperty("--keyboard-inset");
    };
  }, []);

  useEffect(() => {
    const refresh = () => setQueueCount(countAllOfflineDrafts());
    refresh();
    const unsubMeal = subscribeMealDraftQueue(refresh);
    const unsubWater = subscribeWaterDraftQueue(refresh);
    const unsubWeight = subscribeWeightDraftQueue(refresh);
    const unsubDiary = subscribeDiaryNoteDraftQueue(refresh);
    const unsubSets = subscribeWorkoutSetDraftQueue(refresh);
    const unsubEx = subscribeWorkoutExerciseDraftQueue(refresh);
    const unsubLocal = subscribeLocalWorkoutSessions(refresh);
    const unsubShopping = subscribeShoppingSyncDraft(refresh);
    const unsubAi = subscribeAssistantApplyQueue(refresh);
    const unsubRewards = subscribeRewardsDraftQueue(refresh);
    return () => {
      unsubMeal();
      unsubWater();
      unsubWeight();
      unsubDiary();
      unsubLocal();
      unsubEx();
      unsubSets();
      unsubShopping();
      unsubAi();
      unsubRewards();
    };
  }, []);

  const { revealGym } = useCalmPrefs();
  const composer = showAdd && (camera ?? showsComposer(pathname));
  const tabsBefore = APP_NAV.slice(0, 2);
  const tabsAfter = APP_NAV.slice(2);

  return (
    <nav className="mobile-tab-bar shrink-0 md:hidden" aria-label="Основные разделы">
      {composer ? <BottomComposer date={date} disabled={confirmOpen} hideCamera /> : null}
      <div className="mobile-tab-bar__dock">
        {tabsBefore.map((item) => (
          <TabLink
            key={item.href}
            item={item}
            pathname={pathname}
            date={date}
            queueCount={item.href === "/ration" ? queueCount : 0}
            revealGym={revealGym}
          />
        ))}
        {composer ? (
          <button
            type="button"
            className={`mobile-tab-bar__cam${pressed ? " cv-anim-press" : ""}`}
            aria-label="Сфоткать еду"
            disabled={confirmOpen}
            onClick={() => {
              setPressed(true);
              requestOpenFoodCamera();
            }}
            onAnimationEnd={() => setPressed(false)}
          >
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
              <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" strokeLinejoin="round" />
              <circle cx="12" cy="13" r="3" />
            </svg>
          </button>
        ) : null}
        {tabsAfter.map((item) => (
          <TabLink
            key={item.href}
            item={item}
            pathname={pathname}
            date={date}
            queueCount={item.href === "/ration" ? queueCount : 0}
            revealGym={revealGym}
          />
        ))}
      </div>
    </nav>
  );
}

function TabLink({
  item,
  pathname,
  date,
  queueCount,
  revealGym,
}: {
  item: (typeof APP_NAV)[number];
  pathname: string;
  date?: string;
  queueCount: number;
  revealGym: boolean | null;
}) {
  if (item.href === "/workouts" && revealGym === false) {
    return (
      <button
        type="button"
        className="mobile-tab-bar__link min-h-11"
        aria-label="Показать зал"
        title="Откроется после первой записи"
        data-testid="show-gym"
        onClick={() => void saveReveal("gym")}
      >
        <span className="truncate">Показать зал</span>
      </button>
    );
  }
  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
  const href = date && navKeepsDate(item.href) ? withDateQuery(item.href, date) : item.href;
  const showQueueBadge = queueCount > 0;

  return (
    <Link
      href={href}
      prefetch={false}
      className={`mobile-tab-bar__link${active ? " mobile-tab-bar__link--active" : ""}`}
      aria-label={
        showQueueBadge
          ? `${item.label}: ${queueCount} ждёт сеть`
          : item.label
      }
      title={showQueueBadge ? `${queueCount} в очереди — ждёт сеть` : undefined}
    >
      <div className="mobile-tab-bar__icon">
        <NavIcon
          name={item.icon}
          className={`h-5 w-5 ${active ? "text-[var(--accent)]" : "text-[var(--muted)]"}`}
        />
        {showQueueBadge ? (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--warn)] px-1 text-[length:var(--type-caption-size)] font-bold leading-none text-white">
            {queueCount > 9 ? "9+" : queueCount}
          </span>
        ) : null}
      </div>
      <span className="truncate">{item.shortLabel}</span>
    </Link>
  );
}
