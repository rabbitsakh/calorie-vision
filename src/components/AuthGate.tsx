"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AppSplash } from "@/components/AppSplash";
import { isApkWebView, resumeCapacitorSessionInPlace } from "@/lib/capacitor-resume";
import { probeOnline } from "@/lib/connectivity";
import {
  hasOfflineSessionCache,
  writeOfflineSessionCache,
} from "@/lib/offline-session";
import { markBootSplashShown } from "@/lib/splash-tips";

export function AuthGate({ children, guest }: { children: ReactNode; guest?: ReactNode }) {
  const { data: session, status } = useSession();
  const [resuming, setResuming] = useState(false);
  /** Soft-pass when offline with a cached prior login. */
  const [offlinePass, setOfflinePass] = useState(false);
  const [checkingOffline, setCheckingOffline] = useState(false);
  const resumeTried = useRef(false);

  useEffect(() => {
    if (status === "authenticated" && session) {
      writeOfflineSessionCache(session);
      setOfflinePass(false);
      setCheckingOffline(false);
      resumeTried.current = false;
      return;
    }

    if (status !== "unauthenticated") return;

    let cancelled = false;
    setCheckingOffline(true);

    void (async () => {
      const cached = hasOfflineSessionCache();
      const online = await probeOnline(2500);

      if (cancelled) return;

      if (!online && cached) {
        // Stay in the app shell with last-known identity — no resume navigation.
        setOfflinePass(true);
        setResuming(false);
        setCheckingOffline(false);
        return;
      }

      setOfflinePass(false);
      setCheckingOffline(false);

      if (!online) {
        // No cache and no network — show login (do not hit capacitor-resume).
        return;
      }

      if (!isApkWebView() || resumeTried.current) return;
      resumeTried.current = true;
      setResuming(true);
      const started = await resumeCapacitorSessionInPlace();
      if (cancelled) return;
      if (!started) setResuming(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [status, session]);

  useEffect(() => {
    if (status === "loading" || resuming || checkingOffline) {
      // Wave B2: mark so /ration skips a second fullscreen brand splash.
      markBootSplashShown();
    }
  }, [status, resuming, checkingOffline]);

  if (status === "loading" || resuming || checkingOffline) {
    return <AppSplash status="Входим…" tipContext={{}} />;
  }

  if (status === "authenticated" || offlinePass) {
    return <div className="boot-enter">{children}</div>;
  }

  if (guest) return <>{guest}</>;

  return (
    <section className="boot-enter mx-auto w-full max-w-md rounded-[var(--radius-card)] border border-[var(--border-quiet)] bg-[var(--card)] p-8 text-center text-[var(--foreground)] shadow-[var(--shadow-card)]">
      <p className="font-display text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
        Calorie Vision
      </p>
      <h2 className="font-display mt-3 text-xl font-semibold tracking-tight text-[var(--ink)]">
        Войдите, чтобы начать
      </h2>
      <p className="mt-2 text-sm text-[var(--muted-strong)]">
        Дневник питания привязан к вашему аккаунту — войдите через Яндекс, Google, VK, Telegram или
        email.
      </p>
      <Link href="/login" className="btn btn-primary mt-6 inline-flex">
        Войти
      </Link>
    </section>
  );
}
