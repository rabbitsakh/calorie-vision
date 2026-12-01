"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { DayFeedEvent, PlannedSlot } from "@/lib/day-feed-events";
import { requestOpenFoodAddPicker } from "@/lib/open-food-camera";
import { requestOpenWaterQuick } from "@/lib/open-water-quick";
import { requestOpenWeightQuick } from "@/lib/open-weight-quick";
import { formatWaterDelta, formatWaterLiters } from "@/lib/water-display";

export type FeedDot = "meal" | "gym" | "weight" | "water" | "empty";

export function feedTimeLabel(atMs: number | null, timezone?: string | null): string {
  if (atMs == null) return "";
  return new Date(atMs).toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
    ...(timezone ? { timeZone: timezone } : {}),
  });
}

/** One «Лента дня» line: time · dot on the rail · card. */
export function FeedTimelineItem({
  time,
  dot,
  children,
}: {
  time: string;
  dot: FeedDot;
  children: ReactNode;
}) {
  return (
    <div className="feed-tl-item">
      <span className="feed-tl-time">{time}</span>
      <span className="feed-tl-rail" aria-hidden>
        <i className={`feed-tl-dot feed-tl-dot--${dot}`} />
        <u />
      </span>
      <div className="feed-tl-body">{children}</div>
    </div>
  );
}

/** Non-meal moment in the day feed — card on the rail, links to its own screen. */
export function DayEventRow({ event, timezone }: { event: DayFeedEvent; timezone?: string | null }) {
  if (event.kind === "water") {
    return (
      <FeedTimelineItem time={feedTimeLabel(event.atMs, timezone)} dot="water">
        <div className="feed-card day-event-row--water" data-testid="day-event-water">
          <span className="feed-card-t1">
            {event.title}
            <button
              type="button"
              className="feed-mini-btn"
              aria-label={`Добавить ${formatWaterLiters(event.waterAddMl ?? 250)} л воды`}
              onClick={() => requestOpenWaterQuick()}
            >
              {formatWaterDelta(event.waterAddMl ?? 250)}
            </button>
          </span>
          {event.detail ? <span className="feed-card-t2">{event.detail}</span> : null}
        </div>
      </FeedTimelineItem>
    );
  }

  return (
    <FeedTimelineItem time={feedTimeLabel(event.atMs, timezone)} dot={event.kind}>
      <Link
        href={event.href}
        className={`feed-card day-event-row--${event.kind}${event.live ? " feed-card--live" : ""}`}
        data-testid={`day-event-${event.kind}`}
      >
        <span className="feed-card-t1">
          {event.title}
          {event.live ? <span className="feed-tag feed-tag--live">идёт</span> : null}
          {event.record ? <span className="feed-tag feed-tag--record">Рекорд</span> : null}
        </span>
        {event.recordLine ? <span className="feed-card-t2">{event.recordLine}</span> : null}
        {event.detail ? <span className="feed-card-t2">{event.detail}</span> : null}
      </Link>
    </FeedTimelineItem>
  );
}

/** Dashed «что дальше» slot at the end of today's feed. */
export function PlannedSlotRow({
  slot,
  extra,
}: {
  slot: PlannedSlot;
  /** Second quick action («Как вчера») — takes the main button slot. */
  extra?: { label: string; onClick: () => void } | null;
}) {
  const run = () => {
    if (slot.action.kind === "weight") requestOpenWeightQuick();
    else requestOpenFoodAddPicker({ mealType: slot.action.mealType });
  };
  const title =
    slot.action.kind === "meal" ? `Добавить ${slot.title.toLowerCase()}` : slot.title;
  return (
    <FeedTimelineItem time={slot.timeLabel} dot="empty">
      <button
        type="button"
        className="feed-card feed-card--dash d3-empty-meal"
        data-testid={slot.key}
        onClick={extra?.onClick ?? run}
      >
        <span className="d3-empty-icon" aria-hidden>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 5v14M5 12h14" strokeLinecap="round" />
          </svg>
        </span>
        <span className="d3-empty-copy">
          <span className="ds-title">{title}</span>
          {slot.detail ? <span className="ds-meta">{slot.detail}</span> : null}
        </span>
        <span className="feed-mini-btn">{extra?.label ?? slot.actionLabel}</span>
      </button>
    </FeedTimelineItem>
  );
}
