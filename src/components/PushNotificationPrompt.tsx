"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Mascot } from "@/components/Mascot";
import { MASCOT_COPY } from "@/lib/mascot-copy";
import { PwaInstallWizard } from "@/components/PwaInstallWizard";
import { detectCapacitorShell } from "@/lib/capacitor-bridge";
import {
  getPushCapability,
  getPushPromptDismissed,
  setPushPromptDismissed,
} from "@/lib/push-client";
import { subscribeBrowserPush } from "@/lib/push-subscribe";
import { trackPushEnabledGoal } from "@/lib/metrika-funnel";
import { useOptionalRationDay } from "@/components/RationDayProvider";
import {
  PUSH_OFFER_DEFAULTS,
  PUSH_OFFER_LINES,
  prefsFromPushOffer,
  shouldOfferPushReminders,
  togglePushOffer,
  type PushOfferKind,
} from "@/lib/push-offer";
import { withBasePath } from "@/lib/paths";

export function PushNotificationPrompt() {
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hintOnly, setHintOnly] = useState(false);
  const [hintText, setHintText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [capacitorLocal, setCapacitorLocal] = useState(false);
  const [selected, setSelected] = useState<PushOfferKind[]>([...PUSH_OFFER_DEFAULTS]);
  const day = useOptionalRationDay();
  const mealsToday = day?.data?.meals?.entries?.length ?? 0;
  const daysLogged = day?.data?.streak?.daysLoggedTotal ?? 0;
  const hasSavedMeal = mealsToday > 0 || daysLogged > 0;

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (day?.loading && !day.data) return;
    if (!shouldOfferPushReminders({ hasSavedMeal, dismissed: getPushPromptDismissed() })) {
      setVisible(false);
      return;
    }
    let cancelled = false;

    void (async () => {
      await detectCapacitorShell(2500);
      if (cancelled) return;

      const cap = getPushCapability();

      if (cap.kind === "ios-browser" && !getPushPromptDismissed()) {
        setHintOnly(true);
        setHintText(cap.detail);
        setVisible(true);
        return;
      }

      if (cap.channel === "capacitor-local") {
        if (getPushPromptDismissed()) return;
        setCapacitorLocal(true);
        setHintOnly(false);
        setHintText(null);
        setVisible(true);
        return;
      }

      if (!cap.canSubscribe || cap.permission !== "default") return;
      if (getPushPromptDismissed()) return;

      setHintOnly(false);
      setHintText(null);
      setVisible(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [day?.data, day?.loading, hasSavedMeal]);

  const subscribe = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const prefs = prefsFromPushOffer(selected);
      await fetch(withBasePath("/api/account"), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pushReminderPrefs: prefs }),
      }).catch(() => {
        // разрешение всё равно спросим только по этой кнопке
      });
      const result = await subscribeBrowserPush({ prefs });
      if (result.ok) {
        trackPushEnabledGoal();
        setPushPromptDismissed(false);
        setVisible(false);
      } else {
        setError(result.error || "Не удалось подключить уведомления. Попробуйте ещё раз.");
      }
    } catch {
      setError("Не удалось подключить уведомления. Попробуйте ещё раз.");
    } finally {
      setLoading(false);
    }
  }, [selected]);

  function dismiss() {
    setPushPromptDismissed(true);
    setVisible(false);
  }

  if (!visible && !wizardOpen) return null;

  return (
    <>
      {visible ? (
        hintOnly ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-4">
            <div className="flex items-start gap-3">
              <Mascot pose="tip" size="sm" className="shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-amber-950">{MASCOT_COPY.pushIosHint.title}</p>
                <p className="mt-1 text-sm text-amber-900">
                  {hintText ?? MASCOT_COPY.pushIosHint.fallbackBody}
                </p>
                <p className="mt-1 text-sm text-amber-800">{MASCOT_COPY.pushIosHint.statusHint}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-on-tint text-sm text-amber-900"
                    onClick={() => setWizardOpen(true)}
                  >
                    {MASCOT_COPY.pushIosHint.install}
                  </button>
                  <Link
                    href={withBasePath("/profile#reminders")}
                    className="btn-quiet text-sm text-amber-800"
                    onClick={dismiss}
                  >
                    Напоминания в профиле
                  </Link>
                  <button type="button" className="btn-quiet text-sm text-amber-800" onClick={dismiss}>
                    {MASCOT_COPY.pushIosHint.dismiss}
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--border-quiet)] bg-[var(--accent-soft)]/50 p-4">
            <div className="flex items-start gap-3">
              <Mascot pose="idle" size="sm" className="shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-[var(--accent-ink)]">{MASCOT_COPY.pushPrompt.title}</p>
                <p className="mt-1 text-sm text-[var(--muted-strong)]">
                  {capacitorLocal
                    ? "В приложении — локальные напоминания. Разрешение спросим только после «Включить»."
                    : "Разрешение системы спросим только после «Включить»."}
                </p>
                <ul className="mt-2 space-y-1 text-sm text-[var(--muted-strong)]" data-testid="push-offer-preview">
                  {PUSH_OFFER_LINES.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <div className="mt-3 flex flex-wrap gap-2">
                  {(["lunch", "close_day"] as const).map((kind) => {
                    const on = selected.includes(kind);
                    return (
                      <button
                        key={kind}
                        type="button"
                        className={`min-h-11 rounded-full px-3 text-sm font-semibold ${
                          on
                            ? "bg-[var(--accent)] text-white"
                            : "bg-[var(--surface-mist)] text-[var(--foreground)]"
                        }`}
                        aria-pressed={on}
                        onClick={() => setSelected((current) => togglePushOffer(current, kind))}
                      >
                        {kind === "lunch" ? "Обед" : "Закрыть день"}
                      </button>
                    );
                  })}
                </div>
                {error ? <p className="mt-2 text-sm text-rose-700">{error}</p> : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-on-tint text-sm text-[var(--accent-ink)]"
                    disabled={loading}
                    onClick={() => void subscribe()}
                  >
                    {loading ? MASCOT_COPY.pushPrompt.enabling : MASCOT_COPY.pushPrompt.enable}
                  </button>
                  {!capacitorLocal ? (
                    <button
                      type="button"
                      className="btn-quiet text-sm text-[var(--accent-ink)]"
                      onClick={() => setWizardOpen(true)}
                    >
                      {MASCOT_COPY.pushPrompt.install}
                    </button>
                  ) : (
                    <Link
                      href={withBasePath("/profile#reminders")}
                      className="btn-quiet text-sm text-[var(--accent-ink)]"
                      onClick={dismiss}
                    >
                      Настройки
                    </Link>
                  )}
                  <button type="button" className="btn-quiet text-sm text-[var(--accent-ink)]" onClick={dismiss}>
                    {MASCOT_COPY.pushPrompt.later}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )
      ) : null}

      <PwaInstallWizard
        open={wizardOpen}
        prefer="auto"
        onClose={() => setWizardOpen(false)}
      />
    </>
  );
}
