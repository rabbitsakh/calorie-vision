"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Mascot, type MascotPose } from "@/components/Mascot";
import { PwaInstallWizard } from "@/components/PwaInstallWizard";
import { detectCapacitorShell, isCapacitorNative } from "@/lib/capacitor-bridge";
import {
  checkCapacitorNotificationPermission,
  isCapacitorRemindersEnabled,
  syncCapacitorLocalRemindersIfEnabled,
} from "@/lib/capacitor-local-reminders";
import {
  getPushCapability,
  setPushPromptDismissed,
  type PushCapability,
} from "@/lib/push-client";
import { subscribeBrowserPush, testPushDelivery } from "@/lib/push-subscribe";
import { trackPushEnabledGoal } from "@/lib/metrika-funnel";
import { withBasePath } from "@/lib/paths";
import {
  QUIET_FIRST_RUN_KINDS,
  REMINDER_SCHEDULE,
  isEmptyPushReminderPrefs,
  isOptInReminder,
  quietFirstRunPrefs,
  reminderKindLabel,
  type PushReminderPrefs,
  type ReminderKind,
} from "@/lib/push-reminder-schedule";
import { habitHourPrompt } from "@/lib/habit-hour";
import { clampHour, formatQuietHoursLabel } from "@/lib/quiet-hours";
import { syncQuietHoursPrefs, syncQuietHoursTimezone } from "@/lib/quiet-hours-prefs";
import {
  pushActionLabel,
  pushUxMatrixSteps,
  resolvePushUxState,
  type PushUxAction,
  type PushUxState,
} from "@/lib/push-ux-state";

type ServerPushStatus = {
  subscribed: boolean;
  count: number;
};

type ReminderPrefRow = {
  enabled: boolean;
  hour: number;
};

function defaultPrefRows(): Record<ReminderKind, ReminderPrefRow> {
  const quiet = quietFirstRunPrefs();
  const rows = {} as Record<ReminderKind, ReminderPrefRow>;
  for (const slot of REMINDER_SCHEDULE) {
    rows[slot.kind] = {
      enabled: quiet[slot.kind]?.enabled !== false,
      hour: slot.hour,
    };
  }
  return rows;
}

function prefsFromServer(raw: PushReminderPrefs | null | undefined): Record<ReminderKind, ReminderPrefRow> {
  const rows = defaultPrefRows();
  if (isEmptyPushReminderPrefs(raw)) return rows;
  for (const slot of REMINDER_SCHEDULE) {
    const pref = raw![slot.kind];
    if (!pref) {
      rows[slot.kind] = {
        enabled: !isOptInReminder(slot.kind),
        hour: slot.hour,
      };
      continue;
    }
    rows[slot.kind] = {
      enabled: pref.enabled !== false,
      hour: pref.hour != null ? pref.hour : slot.hour,
    };
  }
  return rows;
}

function poseForUx(ux: PushUxState): MascotPose {
  if (ux.tone === "ok") return "cheer";
  if (ux.tone === "warn") return "idle";
  if (ux.id === "install-needed" || ux.id === "needs-resync") return "tip";
  return "tip";
}

function permissionLabelRu(permission: PushCapability["permission"]): string {
  switch (permission) {
    case "granted":
      return "разрешено";
    case "denied":
      return "запрещено";
    case "default":
      return "ещё не спрашивали";
    default:
      return "неизвестно";
  }
}

function toneClasses(tone: PushUxState["tone"]): string {
  switch (tone) {
    case "ok":
      return "border-[var(--accent)]/25 bg-[var(--accent-soft)]/60";
    case "warn":
      return "border-amber-200 bg-amber-50/90";
    case "tip":
      return "border-[var(--accent)]/25 bg-[var(--accent-soft)]/70";
    default:
      return "border-[var(--border-quiet)] bg-[var(--surface-mist)]";
  }
}

function matrixStepClasses(status: "done" | "current" | "todo" | "blocked"): string {
  switch (status) {
    case "done":
      return "border-[var(--accent)]/35 bg-[var(--accent-soft)] text-[var(--accent-ink)]";
    case "current":
      return "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)] ring-1 ring-[var(--accent)]/40";
    case "blocked":
      return "border-amber-300 bg-amber-100 text-amber-950";
    default:
      return "border-[var(--border-quiet)] bg-white text-[var(--muted)]";
  }
}

export function PushRemindersSettings() {
  const [cap, setCap] = useState<PushCapability | null>(null);
  const [server, setServer] = useState<ServerPushStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [quietStart, setQuietStart] = useState<string>("");
  const [quietEnd, setQuietEnd] = useState<string>("");
  const [quietSaving, setQuietSaving] = useState(false);
  const [reminderPrefs, setReminderPrefs] = useState<Record<ReminderKind, ReminderPrefRow>>(defaultPrefRows);
  const [habitSuggestions, setHabitSuggestions] = useState<
    Array<{ mealType: "BREAKFAST" | "LUNCH" | "DINNER"; hour: number; prompt: string }>
  >([]);
  const [prefsSaving, setPrefsSaving] = useState(false);
  const [showMoreReminders, setShowMoreReminders] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardMode, setWizardMode] = useState<"install" | "reinstall">("install");

  const refresh = useCallback(async () => {
    // APK: bridge / html.capacitor-native can land a tick after mount — wait first
    // so we do not freeze the UI on «Уведомления недоступны» (no PushManager).
    await detectCapacitorShell(2500);
    const base = getPushCapability();
    let nextCap = base;
    let nextServer: ServerPushStatus | null = null;

    if (isCapacitorNative() || base.channel === "capacitor-local") {
      const [permission, enabled] = await Promise.all([
        checkCapacitorNotificationPermission(),
        isCapacitorRemindersEnabled(),
      ]);
      const mappedPermission: PushCapability["permission"] =
        permission === "granted"
          ? "granted"
          : permission === "denied"
            ? "denied"
            : permission === "prompt"
              ? "default"
              : "unknown";
      nextCap = {
        ...base,
        kind: "capacitor-local",
        channel: "capacitor-local",
        canSubscribe: permission !== "denied",
        isStandalone: true,
        permission: mappedPermission,
        title:
          permission === "denied"
            ? "Уведомления запрещены"
            : enabled
              ? "Локальные напоминания"
              : "Напоминания в приложении",
        detail:
          permission === "denied"
            ? "Разрешите уведомления в настройках Android для Calorie Vision."
            : "В APK — локальные уведомления на устройстве по расписанию ниже (без Web Push).",
      };
      nextServer = { subscribed: enabled, count: enabled ? 1 : 0 };
    } else {
      try {
        const resp = await fetch(withBasePath("/api/push/subscribe"));
        if (resp.ok) {
          const data = (await resp.json()) as ServerPushStatus;
          nextServer = data;
        }
      } catch {
        nextServer = null;
      }
    }

    setCap(nextCap);
    setServer(nextServer);

    try {
      const accountResp = await fetch(withBasePath("/api/account"));
      if (accountResp.ok) {
        const account = (await accountResp.json()) as {
          quietHoursStart?: number | null;
          quietHoursEnd?: number | null;
          timezone?: string | null;
          pushReminderPrefs?: PushReminderPrefs | null;
        };
        setQuietStart(
          account.quietHoursStart == null ? "" : String(account.quietHoursStart),
        );
        setQuietEnd(account.quietHoursEnd == null ? "" : String(account.quietHoursEnd));
        syncQuietHoursPrefs(account.quietHoursStart ?? null, account.quietHoursEnd ?? null);
        syncQuietHoursTimezone(account.timezone ?? null);
        setReminderPrefs(prefsFromServer(account.pushReminderPrefs));
      }
    } catch {
      // keep defaults
    }

    try {
      const habitResp = await fetch(withBasePath("/api/push/habit-hours"));
      if (habitResp.ok) {
        const data = (await habitResp.json()) as {
          suggestions?: Array<{ mealType: "BREAKFAST" | "LUNCH" | "DINNER"; hour: number; prompt: string }>;
        };
        setHabitSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
      }
    } catch {
      setHabitSuggestions([]);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const ux = useMemo(() => {
    if (!cap) {
      return resolvePushUxState({
        capability: {
          kind: "loading",
          canSubscribe: false,
          isIos: false,
          isStandalone: false,
          permission: "unknown",
          title: "Проверяем…",
          detail: "",
          channel: "web-push",
        },
        serverSubscribed: null,
      });
    }
    return resolvePushUxState({
      capability: cap,
      serverSubscribed: server == null ? null : server.subscribed,
    });
  }, [cap, server]);

  const matrixSteps = useMemo(() => pushUxMatrixSteps(ux.id), [ux.id]);

  async function saveQuietHours() {
    setQuietSaving(true);
    setError(null);
    setMessage(null);
    const start = quietStart === "" ? null : clampHour(quietStart);
    const end = quietEnd === "" ? null : clampHour(quietEnd);
    if ((quietStart !== "" && start === null) || (quietEnd !== "" && end === null)) {
      setError("Укажите часы тишины от 0 до 23");
      setQuietSaving(false);
      return;
    }
    if ((start == null) !== (end == null)) {
      setError("Укажите и начало, и конец — или очистите оба поля");
      setQuietSaving(false);
      return;
    }
    try {
      const resp = await fetch(withBasePath("/api/account"), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quietHoursStart: start, quietHoursEnd: end }),
      });
      const data = (await resp.json()) as {
        error?: string;
        quietHoursStart?: number | null;
        quietHoursEnd?: number | null;
      };
      if (!resp.ok) {
        setError(data.error ?? "Не удалось сохранить тихие часы");
      } else {
        setQuietStart(data.quietHoursStart == null ? "" : String(data.quietHoursStart));
        setQuietEnd(data.quietHoursEnd == null ? "" : String(data.quietHoursEnd));
        syncQuietHoursPrefs(data.quietHoursStart ?? null, data.quietHoursEnd ?? null);
        setMessage(
          `Тихие часы: ${formatQuietHoursLabel(data.quietHoursStart, data.quietHoursEnd)}`,
        );
        const payload: PushReminderPrefs = {};
        for (const slot of REMINDER_SCHEDULE) {
          const row = reminderPrefs[slot.kind];
          payload[slot.kind] = {
            enabled: row?.enabled ?? !isOptInReminder(slot.kind),
            hour: row?.hour ?? slot.hour,
          };
        }
        await syncCapacitorLocalRemindersIfEnabled(
          payload,
          data.quietHoursStart ?? null,
          data.quietHoursEnd ?? null,
        );
      }
    } catch {
      setError("Не удалось сохранить тихие часы");
    }
    setQuietSaving(false);
  }

  async function saveReminderPrefs() {
    setPrefsSaving(true);
    setError(null);
    setMessage(null);
    const payload: PushReminderPrefs = {};
    for (const slot of REMINDER_SCHEDULE) {
      const row = reminderPrefs[slot.kind];
      const enabled = row?.enabled ?? !isOptInReminder(slot.kind);
      const hour = row?.hour ?? slot.hour;
      payload[slot.kind] = { enabled, hour };
    }
    try {
      const resp = await fetch(withBasePath("/api/account"), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pushReminderPrefs: payload }),
      });
      const data = (await resp.json()) as {
        error?: string;
        pushReminderPrefs?: PushReminderPrefs | null;
      };
      if (!resp.ok) {
        setError(data.error ?? "Не удалось сохранить напоминания");
      } else {
        setReminderPrefs(prefsFromServer(data.pushReminderPrefs));
        setMessage("Настройки напоминаний сохранены");
        const start = quietStart === "" ? null : clampHour(quietStart);
        const end = quietEnd === "" ? null : clampHour(quietEnd);
        await syncCapacitorLocalRemindersIfEnabled(
          data.pushReminderPrefs ?? payload,
          start,
          end,
        );
      }
    } catch {
      setError("Не удалось сохранить напоминания");
    }
    setPrefsSaving(false);
  }

  async function handleEnable() {
    setLoading(true);
    setError(null);
    setMessage(null);
    setPushPromptDismissed(false);

    const payload: PushReminderPrefs = {};
    for (const slot of REMINDER_SCHEDULE) {
      const row = reminderPrefs[slot.kind];
      payload[slot.kind] = {
        enabled: row?.enabled ?? !isOptInReminder(slot.kind),
        hour: row?.hour ?? slot.hour,
      };
    }
    const start = quietStart === "" ? null : clampHour(quietStart);
    const end = quietEnd === "" ? null : clampHour(quietEnd);

    const result = await subscribeBrowserPush({
      prefs: payload,
      quietHoursStart: start,
      quietHoursEnd: end,
    });
    if (result.ok) {
      trackPushEnabledGoal();
      setMessage(
        ux.id === "needs-resync" || ux.id === "active"
          ? cap?.channel === "capacitor-local"
            ? "Расписание обновлено"
            : "Подписка обновлена"
          : "Готово — буду напоминать на этом устройстве",
      );
    } else {
      setError(result.error);
    }
    await refresh();
    setLoading(false);
  }

  async function handleTestPush() {
    setTesting(true);
    setError(null);
    setMessage(null);
    const result = await testPushDelivery();
    if (result.ok) {
      setMessage(
        cap?.channel === "capacitor-local"
          ? "Тестовое уведомление скоро появится"
          : "Тестовое уведомление отправлено",
      );
    } else {
      setError(result.error);
    }
    setTesting(false);
  }

  function openWizard(mode: "install" | "reinstall") {
    setWizardMode(mode);
    setWizardOpen(true);
  }

  function runAction(action: PushUxAction) {
    if (action === "enable" || action === "resync") {
      void handleEnable();
      return;
    }
    if (action === "install") {
      openWizard("install");
      return;
    }
    if (action === "reinstall") {
      openWizard("reinstall");
    }
  }

  if (!cap || cap.kind === "loading") {
    return (
      <section className="profile-settings__nested p-4 md:p-6">
        <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--foreground)]">
          Напоминания
        </h2>
        <p className="mt-1 text-sm text-[var(--muted)]">Проверяем поддержку…</p>
      </section>
    );
  }

  const activeOnServer = Boolean(server?.subscribed);
  const pose = poseForUx(ux);
  const showTest =
    ux.id === "active" && (cap.kind === "granted" || cap.kind === "capacitor-local");
  const isCapLocal = cap.channel === "capacitor-local";

  return (
    <section className="profile-settings__nested p-4 md:p-6">
      <div className="flex items-start gap-3">
        <Mascot pose={pose} size="md" className="shrink-0" />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--foreground)]">
            Напоминания
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            По умолчанию включены обед, ужин, серия, итог недели, мягкое возвращение и вечерний
            чек-ин — в часовом поясе профиля. Завтрак, воду, сводку калорий и «Подведём итог дня?»
            можно включить отдельно. Для каждого типа можно выбрать час.
            {isCapLocal
              ? " В приложении RuStore уведомления локальные на устройстве."
              : " На iPhone — только из приложения с экрана «Домой» (iOS 16.4+)."}
          </p>
        </div>
      </div>

      <div className={`mt-4 rounded-2xl border px-4 py-3 ${toneClasses(ux.tone)}`}>
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
          {isCapLocal ? "Статус в приложении" : "Статус push"}
        </p>
        <ol className="mt-2 flex flex-wrap gap-2" aria-label="Шаги подключения уведомлений">
          {matrixSteps.map((step) => (
            <li
              key={`${step.id}-${step.label}`}
              className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${matrixStepClasses(step.status)}`}
            >
              {step.label}
              {step.status === "done" ? " ✓" : step.status === "current" ? " · сейчас" : ""}
            </li>
          ))}
        </ol>
        <p className="mt-3 text-sm font-semibold text-[var(--foreground)]">{ux.title}</p>
        <p className="mt-1 text-sm text-[var(--muted-strong)]">{ux.detail}</p>
        <dl className="mt-3 grid gap-1 text-xs text-[var(--muted)] sm:grid-cols-2">
          <div>
            Устройство:{" "}
            <span className="font-medium text-[var(--muted-strong)]">
              {isCapLocal ? "приложение (APK)" : cap.isIos ? "iPhone / iPad" : "другое"}
            </span>
          </div>
          <div>
            Режим:{" "}
            <span className="font-medium text-[var(--muted-strong)]">
              {isCapLocal
                ? "локальные уведомления"
                : cap.isStandalone
                  ? "с экрана «Домой»"
                  : "браузер / вкладка"}
            </span>
          </div>
          <div>
            Разрешение:{" "}
            <span className="font-medium text-[var(--muted-strong)]">
              {permissionLabelRu(cap.permission)}
            </span>
          </div>
          <div>
            {isCapLocal ? "На устройстве: " : "На сервере: "}
            <span className="font-medium text-[var(--muted-strong)]">
              {server == null
                ? "—"
                : activeOnServer
                  ? isCapLocal
                    ? "включены"
                    : `подписка есть (${server.count})`
                  : isCapLocal
                    ? "выключены"
                    : "подписки нет"}
            </span>
          </div>
        </dl>
      </div>

      {ux.primaryAction !== "none" || ux.secondaryAction !== "none" || showTest ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {ux.primaryAction !== "none" ? (
            <button
              type="button"
              className="btn btn-primary text-sm"
              disabled={loading && (ux.primaryAction === "enable" || ux.primaryAction === "resync")}
              onClick={() => runAction(ux.primaryAction)}
            >
              {loading && (ux.primaryAction === "enable" || ux.primaryAction === "resync")
                ? "Подключаем…"
                : isCapLocal && ux.primaryAction === "resync"
                  ? "Обновить расписание"
                  : pushActionLabel(ux.primaryAction, ux.id === "active")}
            </button>
          ) : null}
          {ux.secondaryAction !== "none" ? (
            <button
              type="button"
              className="btn btn-secondary text-sm"
              onClick={() => runAction(ux.secondaryAction)}
            >
              {pushActionLabel(ux.secondaryAction)}
            </button>
          ) : null}
          {showTest ? (
            <button
              type="button"
              className="btn btn-secondary text-sm"
              disabled={testing}
              onClick={() => void handleTestPush()}
            >
              {testing ? "Отправляем…" : "Проверить уведомление"}
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="mt-4 rounded-2xl border border-[var(--border-quiet)] bg-white px-4 py-3">
        <p className="text-sm font-semibold text-[var(--foreground)]">Какие напоминания слать</p>
        <p className="mt-1 text-sm text-[var(--muted-strong)]">
          По умолчанию: обед, ужин, серия, неделя, возвращение и чек-ин. «Вы ещё не записали ужин» и «Подведём итог дня?» выключены, пока не включите. Остальные — по желанию.
        </p>
        {habitSuggestions.length > 0 ? (
          <div className="mt-3 flex flex-col gap-2">
            {habitSuggestions.map((suggestion) => {
              const kind =
                suggestion.mealType === "BREAKFAST"
                  ? "breakfast"
                  : suggestion.mealType === "LUNCH"
                    ? "lunch"
                    : "dinner";
              const current = reminderPrefs[kind]?.hour;
              if (current === suggestion.hour) return null;
              return (
                <button
                  key={suggestion.mealType}
                  type="button"
                  className="min-h-11 rounded-xl border border-[var(--border-quiet)] px-3 text-left text-sm font-semibold text-[var(--accent-ink)]"
                  onClick={() => {
                    const next = {
                      ...reminderPrefs,
                      [kind]: {
                        enabled: reminderPrefs[kind]?.enabled ?? true,
                        hour: suggestion.hour,
                      },
                    };
                    setReminderPrefs(next);
                    const payload: PushReminderPrefs = {};
                    for (const slot of REMINDER_SCHEDULE) {
                      const row = next[slot.kind];
                      payload[slot.kind] = {
                        enabled: row?.enabled ?? !isOptInReminder(slot.kind),
                        hour: row?.hour ?? slot.hour,
                      };
                    }
                    void fetch(withBasePath("/api/account"), {
                      method: "PUT",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ pushReminderPrefs: payload }),
                    });
                  }}
                >
                  {suggestion.prompt || habitHourPrompt(suggestion.mealType, suggestion.hour)}
                </button>
              );
            })}
          </div>
        ) : null}
        <ul className="mt-3 space-y-2">
          {REMINDER_SCHEDULE.filter((slot) => QUIET_FIRST_RUN_KINDS.includes(slot.kind)).map((slot) => {
            const row = reminderPrefs[slot.kind] ?? {
              enabled: !isOptInReminder(slot.kind),
              hour: slot.hour,
            };
            return (
              <li
                key={slot.kind}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--surface-mist)] px-3 py-2"
              >
                <label className="flex min-w-0 flex-1 items-center gap-2 text-sm text-[var(--foreground)]">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-[var(--border-quiet)] text-[var(--accent-ink)] focus:ring-[var(--accent)]"
                    checked={row.enabled}
                    onChange={(event) => {
                      const enabled = event.target.checked;
                      setReminderPrefs((prev) => ({
                        ...prev,
                        [slot.kind]: { ...prev[slot.kind], enabled, hour: prev[slot.kind]?.hour ?? slot.hour },
                      }));
                    }}
                  />
                  <span className="min-w-0">{reminderKindLabel(slot.kind, row.hour)}</span>
                </label>
                <select
                  className="rounded-xl border border-[var(--border-quiet)] bg-white px-2 py-1.5 text-sm"
                  value={String(row.hour)}
                  disabled={!row.enabled}
                  aria-label={`Час: ${slot.kind}`}
                  onChange={(event) => {
                    const hour = Number(event.target.value);
                    setReminderPrefs((prev) => ({
                      ...prev,
                      [slot.kind]: { enabled: prev[slot.kind]?.enabled ?? !isOptInReminder(slot.kind), hour },
                    }));
                  }}
                >
                  {Array.from({ length: 24 }, (_, hour) => (
                    <option key={hour} value={String(hour)}>
                      {String(hour).padStart(2, "0")}:00
                    </option>
                  ))}
                </select>
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          className="mt-2 text-sm font-semibold text-[var(--accent-ink)] underline-offset-2 hover:underline"
          onClick={() => setShowMoreReminders((v) => !v)}
        >
          {showMoreReminders ? "Скрыть дополнительные" : "Ещё напоминания"}
        </button>
        {showMoreReminders ? (
          <ul className="mt-2 space-y-2">
            {REMINDER_SCHEDULE.filter((slot) => !QUIET_FIRST_RUN_KINDS.includes(slot.kind)).map((slot) => {
              const row = reminderPrefs[slot.kind] ?? {
              enabled: !isOptInReminder(slot.kind),
              hour: slot.hour,
            };
              return (
                <li
                  key={slot.kind}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--surface-mist)] px-3 py-2"
                >
                  <label className="flex min-w-0 flex-1 items-center gap-2 text-sm text-[var(--foreground)]">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-[var(--border-quiet)] text-[var(--accent-ink)] focus:ring-[var(--accent)]"
                      checked={row.enabled}
                      onChange={(event) => {
                        const enabled = event.target.checked;
                        setReminderPrefs((prev) => ({
                          ...prev,
                          [slot.kind]: {
                            ...prev[slot.kind],
                            enabled,
                            hour: prev[slot.kind]?.hour ?? slot.hour,
                          },
                        }));
                      }}
                    />
                    <span className="min-w-0">{reminderKindLabel(slot.kind, row.hour)}</span>
                  </label>
                  <select
                    className="rounded-xl border border-[var(--border-quiet)] bg-white px-2 py-1.5 text-sm"
                    value={String(row.hour)}
                    disabled={!row.enabled}
                    aria-label={`Час: ${slot.kind}`}
                    onChange={(event) => {
                      const hour = Number(event.target.value);
                      setReminderPrefs((prev) => ({
                        ...prev,
                        [slot.kind]: { enabled: prev[slot.kind]?.enabled ?? !isOptInReminder(slot.kind), hour },
                      }));
                    }}
                  >
                    {Array.from({ length: 24 }, (_, hour) => (
                      <option key={hour} value={String(hour)}>
                        {String(hour).padStart(2, "0")}:00
                      </option>
                    ))}
                  </select>
                </li>
              );
            })}
          </ul>
        ) : null}
        <button
          type="button"
          className="btn btn-secondary mt-3 text-sm"
          disabled={prefsSaving}
          onClick={() => void saveReminderPrefs()}
        >
          {prefsSaving ? "Сохраняем…" : "Сохранить напоминания"}
        </button>
      </div>

      <div className="mt-4 rounded-2xl border border-[var(--border-quiet)] bg-white px-4 py-3">
        <p className="text-sm font-semibold text-[var(--foreground)]">Тихие часы</p>
        <p className="mt-1 text-sm text-[var(--muted-strong)]">
          В этом интервале (по часовому поясу профиля) не приходят напоминания и не показываются
          празднования. Можно через полночь — например, с 22 до 7.
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="text-sm text-[var(--muted-strong)]">
            С
            <select
              className="mt-1 block rounded-xl border border-[var(--border-quiet)] bg-[var(--surface-mist)] px-3 py-2 text-sm"
              value={quietStart}
              onChange={(event) => setQuietStart(event.target.value)}
            >
              <option value="">выкл</option>
              {Array.from({ length: 24 }, (_, hour) => (
                <option key={hour} value={String(hour)}>
                  {String(hour).padStart(2, "0")}:00
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm text-[var(--muted-strong)]">
            До
            <select
              className="mt-1 block rounded-xl border border-[var(--border-quiet)] bg-[var(--surface-mist)] px-3 py-2 text-sm"
              value={quietEnd}
              onChange={(event) => setQuietEnd(event.target.value)}
            >
              <option value="">выкл</option>
              {Array.from({ length: 24 }, (_, hour) => (
                <option key={hour} value={String(hour)}>
                  {String(hour).padStart(2, "0")}:00
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="btn btn-secondary text-sm"
            disabled={quietSaving}
            onClick={() => void saveQuietHours()}
          >
            {quietSaving ? "Сохраняем…" : "Сохранить"}
          </button>
        </div>
        <p className="mt-2 text-xs text-[var(--muted)]">
          Сейчас: {formatQuietHoursLabel(
            quietStart === "" ? null : Number(quietStart),
            quietEnd === "" ? null : Number(quietEnd),
          )}
        </p>
      </div>

      <div className="mt-4 rounded-2xl border border-[var(--accent)]/20 bg-[var(--accent-soft)]/70 px-4 py-3">
        <p className="text-sm font-semibold text-[var(--foreground)]">Установка на телефон</p>
        <p className="mt-1 text-sm text-[var(--muted-strong)]">
          Добавьте приложение на экран «Домой» — на iPhone так работают напоминания. Если
          уведомления запрещены — переустановите ярлык.
        </p>
        <div className="mt-2 flex flex-wrap gap-3">
          <button
            type="button"
            className="text-sm font-semibold text-[var(--accent-ink)] underline-offset-2 hover:underline"
            onClick={() => openWizard("install")}
          >
            Как установить
          </button>
          <button
            type="button"
            className="text-sm font-semibold text-[var(--accent-ink)] underline-offset-2 hover:underline"
            onClick={() => openWizard("reinstall")}
          >
            Переустановить
          </button>
        </div>
      </div>

      {message ? <p className="mt-3 text-sm text-[var(--accent-ink)]">{message}</p> : null}
      {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}

      <PwaInstallWizard
        open={wizardOpen}
        mode={wizardMode}
        prefer={cap.isIos ? "ios" : "auto"}
        onClose={() => setWizardOpen(false)}
      />
    </section>
  );
}
