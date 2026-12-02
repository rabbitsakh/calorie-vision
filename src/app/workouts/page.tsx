"use client";

import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { DeepLinkCapture } from "@/components/DeepLinkCapture";
import { AuthGate } from "@/components/AuthGate";
import { DateNavBar } from "@/components/DateNavBar";
import { OfflineMealQueueBanner } from "@/components/OfflineMealQueueBanner";
import { RevealStub } from "@/components/RevealStub";
import { saveReveal, useCalmPrefs } from "@/components/use-calm-prefs";
import { WorkoutsView } from "@/components/WorkoutsView";
import { useSelectedDate } from "@/lib/use-selected-date";
import { useTimezone } from "@/lib/use-timezone";

export default function WorkoutsPage() {
  const { revealGym } = useCalmPrefs();
  const timezone = useTimezone();
  const { date, setDate, today } = useSelectedDate(timezone);
  const [flushKey, setFlushKey] = useState(0);

  return (
    <AppShell
      title="Зал"
      compact
      description="Тренировки: силовые и кардио, шаблоны, прогрессия."
      date={date}
      headerExtra={
        <DateNavBar date={date} today={today} onDateChange={setDate} />
      }
    >
      <DeepLinkCapture />
      <AuthGate>
        <div className="mb-3">
          <OfflineMealQueueBanner
            selectedDate={date}
            onFlushed={() => setFlushKey((k) => k + 1)}
          />
        </div>
        {revealGym === false ? (
          <RevealStub
            actionLabel="Показать сейчас"
            testId="gym-reveal"
            onShow={() => void saveReveal("gym")}
          />
        ) : (
          <WorkoutsView
            todayKey={today}
            selectedDate={date}
            queueFlushKey={flushKey}
          />
        )}
      </AuthGate>
    </AppShell>
  );
}
