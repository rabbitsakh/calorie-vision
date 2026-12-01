"use client";

import { useEffect, useState } from "react";
import { Mascot } from "@/components/Mascot";
import { useOptionalRationDay } from "@/components/RationDayProvider";
import { formatDateWords } from "@/lib/dates";
import { greetingFor } from "@/lib/home-screen";
import { useTimezone } from "@/lib/use-timezone";

type Props = {
  date: string;
  /** Для превью. Иначе серия берётся из дня. */
  streak?: number;
};

export function HomeMasthead({ date, streak }: Props) {
  const day = useOptionalRationDay();
  const timezone = useTimezone();
  const [greeting, setGreeting] = useState(() => greetingFor(new Date(), timezone));
  const shownStreak =
    streak ?? (day?.data?.date === date ? (day.data.streak?.streak ?? 0) : 0);

  useEffect(() => {
    const tick = () => setGreeting(greetingFor(new Date(), timezone));
    tick();
    const id = window.setInterval(tick, 60_000);
    return () => window.clearInterval(id);
  }, [timezone]);

  return (
    <header className="home-mast">
      <div className="home-mast__copy">
        <p className="ds-meta">{formatDateWords(date)}</p>
        <h2 className="ds-display">{greeting}</h2>
      </div>
      <div className="home-mast__side">
        <p className="home-mast__streak" aria-label={`Серия ${shownStreak}`}>
          <FlameIcon />
          <span>{shownStreak}</span>
        </p>
        <span className="home-mast__avatar" aria-hidden>
          <Mascot pose="idle" size="sm" animate={false} />
        </span>
      </div>
    </header>
  );
}

function FlameIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
      <path
        fill="currentColor"
        d="M12.2 2.4c.4 2.2-.2 3.8-1.3 5.2-1 1.2-2.2 2.1-2.4 3.8-.1.8.1 1.5.5 2.1-1.3-.6-2.2-1.8-2.4-3.3C5.2 12.8 7 15.6 7 18.1 7 21 9.4 22.6 12.2 22.6c3.2 0 5.6-2.1 5.6-5.4 0-3.4-2.2-5.4-3.6-7.4-.6 1.5-1.3 2.4-1.3 2.4s.2-2.6-.7-4.6c-.7-1.6-1.2-3.4 0-5.2z"
      />
    </svg>
  );
}
