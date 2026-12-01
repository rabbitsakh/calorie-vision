"use client";

import { useEffect, useState } from "react";
import { useBannerSlot } from "@/components/BannerPriority";
import {
  markOfflineQueueCoachSeen,
  shouldShowOfflineQueueCoach,
} from "@/lib/first-hour-trust";
import { flushOutbox, subscribeOutboxFlushed, subscribeOutboxRecognition } from "@/lib/outbox/flush";
import { openOfflineQueueSheet } from "@/lib/outbox/sheet-signal";
import { currentSyncStatus } from "@/lib/outbox/snapshot";
import { subscribeOutbox } from "@/lib/outbox/store";

type OfflineMealQueueBannerProps = {
  selectedDate?: string;
  onFlushed?: () => void;
  /** Снимок распознан — родитель может открыть карточку подтверждения. */
  onRecognitionReady?: (selectedDate: string) => void;
  /** Узкая полоска на «Сегодня». Текст ошибки один. */
  compact?: boolean;
};

/**
 * На «Сегодня» баннер только при ошибке отправки.
 * Ожидание показывает значок в шапке. Сам баннер сеть не трогает.
 */
export function OfflineMealQueueBanner({
  selectedDate: _selectedDate,
  onFlushed,
  onRecognitionReady,
  compact = false,
}: OfflineMealQueueBannerProps) {
  const [error, setError] = useState(false);
  const [showCoach, setShowCoach] = useState(false);
  const [flushing, setFlushing] = useState(false);

  useEffect(() => {
    setShowCoach(shouldShowOfflineQueueCoach());
  }, []);

  useEffect(() => {
    const pull = () => setError(currentSyncStatus().kind === "error");
    pull();
    return subscribeOutbox(pull);
  }, []);

  useEffect(() => subscribeOutboxFlushed(() => onFlushed?.()), [onFlushed]);
  useEffect(
    () => subscribeOutboxRecognition((date) => onRecognitionReady?.(date)),
    [onRecognitionReady],
  );

  const shown = useBannerSlot("offline", error);
  if (!shown || !error) return null;

  async function retry() {
    setFlushing(true);
    try {
      await flushOutbox({ manual: true });
    } finally {
      setFlushing(false);
    }
  }

  return (
    <div className={compact ? "ration-day-ops-row" : "flex flex-col gap-2"} role="status">
      <div
        className={
          compact
            ? "ration-day-ops-chip flex items-center gap-2 text-sm"
            : "offline-chrome offline-chrome-pad flex flex-wrap items-center justify-between gap-2 text-sm"
        }
      >
        <button
          type="button"
          className="min-h-11 min-w-0 flex-1 truncate text-left font-semibold text-[var(--danger)]"
          onClick={openOfflineQueueSheet}
        >
          Ошибка отправки
          {showCoach && !compact ? (
            <span className="mt-1 block text-[length:var(--type-caption-size)] font-medium text-[var(--muted)]">
              Откройте очередь и нажмите «Повторить».
            </span>
          ) : null}
        </button>
        {showCoach ? (
          <button
            type="button"
            className="offline-chrome-cta min-h-11 shrink-0"
            onClick={() => {
              markOfflineQueueCoachSeen();
              setShowCoach(false);
            }}
          >
            Понятно
          </button>
        ) : (
          <button
            type="button"
            className="offline-chrome-cta min-h-11 shrink-0"
            disabled={flushing}
            onClick={() => void retry()}
          >
            {flushing ? "…" : "Повторить"}
          </button>
        )}
      </div>
    </div>
  );
}
