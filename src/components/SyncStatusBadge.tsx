"use client";

import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { openOfflineQueueSheet } from "@/lib/outbox/sheet-signal";
import { currentSyncStatus } from "@/lib/outbox/snapshot";
import { syncStatusLabel, type SyncStatus } from "@/lib/outbox/status";
import { subscribeOutbox } from "@/lib/outbox/store";

export function SyncStatusBadgeView({
  status,
  onClick,
}: {
  status: SyncStatus;
  onClick?: () => void;
}) {
  const label = syncStatusLabel(status);
  const tone =
    status.kind === "error"
      ? "text-[var(--danger)]"
      : status.kind === "pending"
        ? "bg-[var(--accent-soft)] text-[var(--accent-ink)]"
        : "text-[var(--muted)]";
  return (
    <button
      type="button"
      data-sync-status={status.kind}
      aria-label={label}
      onClick={onClick}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-full px-2.5 text-xs font-semibold tabular-nums ${tone}`}
      style={
        status.kind === "error"
          ? { background: "color-mix(in srgb, var(--danger) 14%, transparent)" }
          : undefined
      }
    >
      <span aria-hidden="true">
        {status.kind === "error" ? "!" : status.kind === "pending" ? "↑" : "✓"}
      </span>
      <span className="max-w-[9.5rem] truncate">{label}</span>
    </button>
  );
}

export function SyncStatusBadge() {
  const { status: sessionStatus } = useSession();
  const [status, setStatus] = useState<SyncStatus>({ kind: "saved" });
  const [seenWork, setSeenWork] = useState(false);

  useEffect(() => {
    const pull = () => {
      const next = currentSyncStatus();
      if (next.kind !== "saved") setSeenWork(true);
      setStatus(next);
    };
    pull();
    return subscribeOutbox(pull);
  }, []);

  // Гость без очереди не видит «Сохранено». У вошедшего пустая очередь — это и есть «сохранено».
  if (sessionStatus !== "authenticated" && status.kind === "saved" && !seenWork) return null;
  return <SyncStatusBadgeView status={status} onClick={openOfflineQueueSheet} />;
}
