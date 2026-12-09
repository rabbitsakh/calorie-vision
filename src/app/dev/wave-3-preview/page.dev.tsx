"use client";

import { useEffect, useState } from "react";
import { CloseDaySheet, OPEN_CLOSE_DAY_EVENT } from "@/components/CloseDaySheet";
import { DailyLogEmpty } from "@/components/DailyLogEmpty";
import { OnboardingOverlay } from "@/components/OnboardingOverlay";
import { PUSH_OFFER_LINES } from "@/lib/push-offer";
import { STREAK_SHIELD_READY, STREAK_SHIELD_USED } from "@/lib/streak-shield";

const TODAY = "2026-12-01";

/** Локальный кадр волны 3: онбординг, пустой день, пуш, закрытие дня и щит. */
export default function Wave3PreviewPage() {
  const [phase, setPhase] = useState<"boot" | "flow" | "today">("boot");
  const [close, setClose] = useState(false);
  const [shieldUsed, setShieldUsed] = useState(false);

  useEffect(() => {
    const done = new URLSearchParams(window.location.search).get("done") === "1";
    setPhase(done ? "today" : "flow");
  }, []);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[390px] flex-col gap-4 bg-[var(--background)] p-4 text-[var(--foreground)]">
      {phase === "flow" ? (
        <OnboardingOverlay forceOpen onFinished={() => setPhase("today")} />
      ) : (
        <section aria-label="Сегодня">
          <h1 className="font-display text-2xl font-semibold">Сегодня</h1>
          <p>Лишних оверлеев нет</p>
        </section>
      )}

      <DailyLogEmpty
        yesterdayHasMeals={false}
        yesterdayHasBreakfast={false}
        showCopyOptions={false}
        onToggleCopyOptions={() => {}}
        copying={false}
        copyError={null}
        onCopyYesterdayBreakfast={() => {}}
        onCopyYesterday={() => {}}
        onAddFood={() => {}}
        emptyMode="newbie"
        onNewbieFood={() => {}}
      />

      <section className="rounded-2xl border border-[var(--border-quiet)] bg-[var(--accent-soft)]/50 p-4" data-testid="push-offer-card">
        <p className="font-semibold">Напоминания</p>
        <ul className="mt-2 space-y-1 text-sm">
          {PUSH_OFFER_LINES.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <button type="button" className="btn btn-primary mt-3 min-h-11">
          Включить
        </button>
      </section>

      <button
        type="button"
        className="btn btn-secondary min-h-11"
        data-testid="close-day-open"
        onClick={() => {
          setClose(true);
          window.dispatchEvent(new Event(OPEN_CLOSE_DAY_EVENT));
        }}
      >
        Закрыть день
      </button>
      <CloseDaySheet
        open={close}
        onClose={() => setClose(false)}
        today={TODAY}
        selectedDate={TODAY}
      />

      <p data-testid="streak-shield">{shieldUsed ? STREAK_SHIELD_USED : STREAK_SHIELD_READY}</p>
      <button type="button" className="btn-quiet min-h-11 text-sm" onClick={() => setShieldUsed(true)}>
        Показать использованный запас
      </button>
    </main>
  );
}
