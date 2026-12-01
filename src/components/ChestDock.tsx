"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FullscreenCelebration } from "@/components/FullscreenCelebration";
import { LootRevealCard } from "@/components/LootRevealCard";
import {
  flushPendingMetaChests,
  openChest,
  presentChestGrant,
  type ChestRewardPayload,
} from "@/lib/chest-client";
import type { ChestMeterModel } from "@/lib/chest-progress";
import { subscribeChestQueueRefresh } from "@/lib/chest-queue-refresh";
import { OPEN_CHEST_QUICK_EVENT } from "@/lib/open-chest-quick";
import { withBasePath } from "@/lib/paths";
import type { RewardRarity } from "@/lib/rewards";
import {
  isSoftCelebrationQuietBlocked,
  isSoftCelebrationsMutedToday,
} from "@/lib/soft-celebration";
import { toDateKey } from "@/lib/dates";
import {
  getKnownSuccessDays,
  publishReviewMoment,
  rememberSuccessDays,
} from "@/lib/rustore-review-prompt";

type ChestDockProps = {
  selectedDate: string;
  today: string;
  refreshKey: number;
  onOpened?: () => void;
};

/**
 * Chests 2.0 — primary ration surface under DayHero.
 * C3 — opens head of unified ready queue (quest + milestones).
 */
export function ChestDock({
  selectedDate,
  today,
  refreshKey,
  onOpened,
}: ChestDockProps) {
  const [meter, setMeter] = useState<ChestMeterModel | null>(null);
  const [busy, setBusy] = useState(false);
  const [offlineHint, setOfflineHint] = useState<string | null>(null);
  const [quietLoot, setQuietLoot] = useState<ChestRewardPayload | null>(null);
  const [celebrate, setCelebrate] = useState(false);
  const reviewDaysAfterChest = useRef<number | null>(null);
  const [loot, setLoot] = useState<{
    key?: string;
    title: string;
    description: string;
    rarity?: RewardRarity;
    rarityLabel?: string;
  } | null>(null);
  const todayKey = toDateKey(new Date());
  const [showRule, setShowRule] = useState(false);

  useEffect(() => {
    try {
      setShowRule(window.localStorage.getItem(CHEST_RULE_HINT_KEY) !== "1");
    } catch {
      setShowRule(false);
    }
  }, []);

  const dismissRule = () => {
    try {
      window.localStorage.setItem(CHEST_RULE_HINT_KEY, "1");
    } catch {
      // private mode
    }
    setShowRule(false);
  };

  const reload = useCallback(async () => {
    if (selectedDate !== today) {
      setMeter(null);
      return;
    }
    try {
      const resp = await fetch(withBasePath("/api/rewards"), { cache: "no-store" });
      if (!resp.ok) return;
      const data = (await resp.json()) as { chest?: ChestMeterModel };
      if (data.chest) setMeter(data.chest);
    } catch {
      setMeter(null);
    }
  }, [selectedDate, today]);

  useEffect(() => {
    void reload();
  }, [reload, refreshKey]);

  useEffect(() => subscribeChestQueueRefresh(() => void reload()), [reload]);

  const handleOpen = useCallback(async () => {
    if (busy || selectedDate !== today) return;
    if (meter?.state !== "ready") return;
    setBusy(true);
    try {
      const muted = isSoftCelebrationsMutedToday(todayKey);
      const quiet = isSoftCelebrationQuietBlocked();
      // C3 — pop FIFO ready queue (quest or milestone).
      const result = await openChest({ source: "next", action: "open", date: today });
      if (!result) return;

      if (result.queuedOffline) {
        setOfflineHint("Открытие в очереди — уйдёт при связи");
        window.setTimeout(() => setOfflineHint(null), 5200);
        return;
      }

      if (result.chest) setMeter(result.chest);
      else void reload();

      let fullscreen = false;
      if (result.reward) {
        // Quiet: only in-dock LootRevealCard (no duplicate inbox for primary loot).
        if (quiet && !muted) {
          setQuietLoot(result.reward);
          window.setTimeout(() => setQuietLoot(null), 5200);
          flushPendingMetaChests();
        } else {
          presentChestGrant(result.reward, {
            quiet: false,
            muted,
            fallbackTitle: "Сундук открыт",
            fallbackSubtitle: "Награда в коллекции",
            onFullscreen: (reward) => {
              fullscreen = true;
              setLoot({
                key: reward.key,
                title: reward.title,
                description: reward.description,
                rarity: reward.rarity,
                rarityLabel: reward.rarityLabel,
              });
              setCelebrate(true);
            },
          });
        }
      } else {
        flushPendingMetaChests();
      }

      if (typeof result.questDayCount === "number") rememberSuccessDays(result.questDayCount);
      const chestJustOpened =
        Boolean(result.newlyGranted && result.reward) || (result.metaRewards?.length ?? 0) > 0;
      if (chestJustOpened) {
        const successDays = result.questDayCount ?? getKnownSuccessDays() ?? 0;
        if (fullscreen) reviewDaysAfterChest.current = successDays;
        else publishReviewMoment({ moment: "chest-opened", successDays });
      }
      onOpened?.();
    } finally {
      setBusy(false);
    }
  }, [busy, meter?.state, selectedDate, today, todayKey, reload, onOpened]);

  useEffect(() => {
    const onQuick = () => {
      if (selectedDate !== today) return;
      document.getElementById("chest-dock")?.scrollIntoView({ behavior: "smooth", block: "center" });
      void handleOpen();
    };
    window.addEventListener(OPEN_CHEST_QUICK_EVENT, onQuick);
    return () => window.removeEventListener(OPEN_CHEST_QUICK_EVENT, onQuick);
  }, [selectedDate, today, handleOpen]);

  // Keep a mount point so evening «Закрыть день» can scroll/open even while meter loads.
  if (selectedDate !== today) return null;
  if (!meter) {
    return <div id="chest-dock" className="sr-only" aria-hidden />;
  }

  const pct =
    meter.per > 0 ? Math.min(100, Math.round((meter.filled / meter.per) * 100)) : 0;
  const ready = meter.state === "ready";
  const queueExtra =
    ready && meter.queue.length > 1 ? `Ещё в очереди: ${meter.queue.length - 1}` : null;

  return (
    <>
      <section
        id="chest-dock"
        className={`chest-dock ${ready ? "chest-dock--ready" : ""}`}
        aria-label="Прогресс сундука"
      >
        <div className="chest-dock-main">
          <div className="chest-dock-icon" aria-hidden>
            <ChestGlyph ready={ready} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="chest-dock-label">{meter.label}</p>
            <p className="chest-dock-detail">{meter.detail}</p>
            {queueExtra ? <p className="chest-dock-meta">{queueExtra}</p> : null}
            {offlineHint ? <p className="chest-dock-meta">{offlineHint}</p> : null}
            {meter.metaLabel ? (
              <p className="chest-dock-meta">{meter.metaLabel}</p>
            ) : null}
            {!ready ? (
              <div className="chest-dock-bar" aria-hidden>
                <span style={{ width: `${pct}%` }} />
              </div>
            ) : null}
            {showRule ? (
              <div className="chest-dock-rule">
                <p>{CHEST_RULE_HINT}</p>
                <button type="button" onClick={dismissRule}>
                  Понятно
                </button>
              </div>
            ) : null}
            <p className="sr-only">
              {ready
                ? "Сундук готов к открытию"
                : `${meter.filled} из ${meter.per} дней к сундуку`}
            </p>
          </div>
          {ready ? (
            <button
              type="button"
              className="chest-dock-cta"
              disabled={busy}
              onClick={() => void handleOpen()}
            >
              {busy ? "…" : "Открыть"}
            </button>
          ) : null}
        </div>
        {quietLoot ? (
          <div className="chest-dock-quiet">
            <LootRevealCard
              rewardKey={quietLoot.key}
              title={quietLoot.title}
              description={quietLoot.description}
              rarity={quietLoot.rarity}
              rarityLabel={quietLoot.rarityLabel}
              size="toast"
            />
          </div>
        ) : null}
      </section>

      {celebrate && loot ? (
        <FullscreenCelebration
          open
          variant="chest"
          pose="cheer"
          title={loot.title}
          subtitle={loot.description}
          lootKey={loot.key}
          lootRarity={loot.rarity}
          lootRarityLabel={loot.rarityLabel}
          badge="✦"
          durationMs={0}
          ctaLabel="Надеть"
          onClose={() => {
            setCelebrate(false);
            setLoot(null);
            flushPendingMetaChests();
            void reload();
            const successDays = reviewDaysAfterChest.current;
            reviewDaysAfterChest.current = null;
            if (successDays != null) {
              publishReviewMoment({ moment: "chest-opened", successDays });
            }
          }}
        />
      ) : null}
    </>
  );
}

const CHEST_RULE_HINT_KEY = "cv-chest-calm-hint-v1";
const CHEST_RULE_HINT =
  "Сундук копят спокойные дни: запись еды и норма воды. Три таких дня — наклейка, фраза или рамка. Серия и проценты цели считаются отдельно.";

function ChestGlyph({ ready }: { ready: boolean }) {
  return (
    <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden>
      <rect
        x="6"
        y="14"
        width="24"
        height="16"
        rx="3"
        fill={ready ? "var(--art-c-0d7377)" : "var(--art-c-99f6e4)"}
        stroke="var(--art-c-134e4a)"
        strokeWidth="1.4"
      />
      <path
        d="M6 18 H30"
        stroke="var(--art-c-134e4a)"
        strokeWidth="1.4"
        opacity="0.55"
      />
      <rect
        x="8"
        y="8"
        width="20"
        height="8"
        rx="2"
        fill={ready ? "var(--art-c-14b8a6)" : "var(--art-c-ccfbf1)"}
        stroke="var(--art-c-134e4a)"
        strokeWidth="1.3"
      />
      <circle cx="18" cy="20" r="2.2" fill={ready ? "var(--art-c-fde68a)" : "var(--art-c-0d7377)"} />
    </svg>
  );
}
