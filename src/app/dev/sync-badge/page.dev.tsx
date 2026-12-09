"use client";

import { SyncStatusBadgeView } from "@/components/SyncStatusBadge";
import type { SyncStatus } from "@/lib/outbox/status";

const STATES: SyncStatus[] = [
  { kind: "saved" },
  { kind: "pending", count: 4 },
  { kind: "error", count: 2 },
];

/** Три состояния значка для светлой и тёмной темы. Локальный предпросмотр. */
export default function SyncBadgePreviewPage() {
  return (
    <main className="min-h-screen bg-[var(--background)] px-4 py-6 text-[var(--foreground)]">
      <div className="mx-auto flex w-[390px] max-w-full flex-col gap-4">
        {STATES.map((status) => (
          <section
            key={status.kind}
            data-sync-shot={status.kind}
            className="rounded-2xl border border-[var(--border-quiet)] bg-[var(--surface-chrome)] p-3"
          >
            <div className="flex h-12 items-center justify-between gap-2">
              <p className="text-sm font-semibold">Calorie Vision</p>
              <SyncStatusBadgeView status={status} />
            </div>
            {status.kind === "error" ? (
              <div className="offline-chrome offline-chrome-pad mt-3 flex items-center justify-between gap-2 text-sm">
                <p className="font-semibold text-[var(--danger)]">Ошибка отправки</p>
                <button type="button" className="offline-chrome-cta min-h-11">
                  Повторить
                </button>
              </div>
            ) : null}
          </section>
        ))}
      </div>
    </main>
  );
}
