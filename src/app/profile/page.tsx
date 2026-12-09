"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { AuthGate } from "@/components/AuthGate";
import { ProfileForm } from "@/components/ProfileForm";
import { PushRemindersSettings } from "@/components/PushRemindersSettings";
import { FastingWindowSettings } from "@/components/FastingWindowSettings";
import { GamificationQuietToggle } from "@/components/GamificationQuietToggle";
import { UiPreferences } from "@/components/UiPreferences";
const BadgesPanel = dynamic(() => import("@/components/BadgesPanel").then((mod) => mod.BadgesPanel));
const RewardsPanel = dynamic(() => import("@/components/RewardsPanel").then((mod) => mod.RewardsPanel));
import { withBasePath } from "@/lib/paths";
import { useSelectedDate, withDateQuery } from "@/lib/use-selected-date";
import { useTimezone } from "@/lib/use-timezone";

/** D4: settings-list row — hairline group, not a stacked card accordion. */
function ProfileSection({
  id,
  title,
  hint,
  defaultOpen = false,
  forceOpen = false,
  children,
}: {
  id: string;
  title: string;
  hint: string;
  defaultOpen?: boolean;
  forceOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen || forceOpen);
  useEffect(() => {
    if (forceOpen) setOpen(true);
  }, [forceOpen]);

  return (
    <section className="profile-settings__item" id={id}>
      <button
        type="button"
        className="profile-settings__row"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <div className="min-w-0">
          <p className="font-semibold text-[var(--foreground)]">{title}</p>
          <p className="mt-0.5 text-xs text-[var(--muted)]">{hint}</p>
        </div>
        <span
          className={`shrink-0 text-[var(--muted)] transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        >
          ▾
        </span>
      </button>
      {open ? <div className="profile-settings__body">{children}</div> : null}
    </section>
  );
}

function ProfileDoor({
  href,
  title,
  hint,
}: {
  href: string;
  title: string;
  hint: string;
}) {
  return (
    <Link href={href} className="profile-settings__door">
      <span className="min-w-0">
        <span className="block font-semibold text-[var(--foreground)]">{title}</span>
        <span className="mt-0.5 block text-xs text-[var(--muted)]">{hint}</span>
      </span>
      <span className="shrink-0 text-[var(--muted)]" aria-hidden>
        →
      </span>
    </Link>
  );
}

export default function ProfilePage() {
  const [hash, setHash] = useState("");
  const timezone = useTimezone();
  const { date } = useSelectedDate(timezone);

  useEffect(() => {
    const sync = () => setHash(typeof window !== "undefined" ? window.location.hash : "");
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  useEffect(() => {
    if (hash !== "#rewards" && hash !== "#reminders" && hash !== "#nutrient-goals" && hash !== "#account") {
      return;
    }
    const id =
      hash === "#rewards"
        ? "rewards"
        : hash === "#reminders"
          ? "reminders"
          : hash === "#nutrient-goals"
            ? "nutrient-goals"
            : "account";
    const t = window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
    return () => window.clearTimeout(t);
  }, [hash]);

  return (
    <AppShell title="Профиль" compact description="Цели, система и награды." date={date}>
      <AuthGate>
        {/* D4: one settings list — not nested card stacks. */}
        <div className="profile-settings">
          <ProfileSection
            id="account"
            title="Цели и аккаунт"
            hint="Норма, данные, аллергены"
            defaultOpen={hash !== "#rewards" && hash !== "#reminders"}
            forceOpen={hash === "#account" || hash === "#nutrient-goals"}
          >
            <ProfileForm />
          </ProfileSection>

          <div className="profile-settings__group" aria-label="Разделы">
            <ProfileDoor href={withDateQuery("/weight", date)} title="Вес и цель" hint="График и целевой вес" />
            <ProfileDoor href={withDateQuery("/plan", date)} title="Неделя и покупки" hint="План, челлендж, список" />
            <ProfileDoor href={withDateQuery("/workouts", date)} title="Тренировки" hint="Вкладка «Зал»" />
          </div>

          <ProfileSection
            id="reminders"
            title="Система"
            hint="Напоминания, тема, спокойный режим"
            forceOpen={hash === "#reminders"}
          >
            <div className="flex flex-col gap-4">
              <PushRemindersSettings />
              <FastingWindowSettings />
              <UiPreferences />
              <GamificationQuietToggle />
            </div>
          </ProfileSection>

          <ProfileSection
            id="rewards"
            title="Награды"
            hint="Значки и коллекция"
            forceOpen={hash === "#rewards"}
          >
            <div className="flex flex-col gap-4">
              <Link href={withBasePath("/stats#my-path")} className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--accent-ink)]">
                Мой путь
              </Link>
              <Link href={withBasePath("/collection")} className="text-sm font-semibold text-[var(--accent-ink)]">
                Открыть коллекцию наборов
              </Link>
              <BadgesPanel />
              <RewardsPanel />
            </div>
          </ProfileSection>
        </div>
      </AuthGate>
    </AppShell>
  );
}
