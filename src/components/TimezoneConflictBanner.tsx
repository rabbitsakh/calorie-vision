"use client";

import { useSession } from "next-auth/react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  detectDeviceTimezone,
  timezonesCurrentlyEquivalent,
} from "@/lib/device-timezone";
import { clearTimezoneCache } from "@/lib/use-timezone";
import { withBasePath } from "@/lib/paths";
import { useBannerSlot } from "@/components/BannerPriority";

/** Persist across Android WebView restarts (sessionStorage clears on cold start). */
const DISMISS_KEY = "cv-tz-mismatch-dismiss";

function dismissToken(profile: string, device: string): string {
  return `${profile}|${device}`;
}

/**
 * Soft banner when device and profile currently have different UTC offsets.
 * Same GMT (e.g. Asia/Sakhalin vs Asia/Magadan / Etc/GMT-11) is not a conflict.
 * One-tap sync writes device TZ to the account.
 */
export function TimezoneConflictBanner() {
  const { status } = useSession();
  const [profileTz, setProfileTz] = useState<string | null>(null);
  const [deviceTz, setDeviceTz] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const device = detectDeviceTimezone();
    setDeviceTz(device);
    if (!device || status !== "authenticated") return;

    let cancelled = false;
    void (async () => {
      try {
        const resp = await fetch(withBasePath("/api/account"));
        if (!resp.ok) return;
        const data = (await resp.json()) as { timezone?: string | null };
        const profile = data.timezone?.trim() || null;
        if (cancelled) return;
        setProfileTz(profile);
        if (!profile) return;
        if (timezonesCurrentlyEquivalent(profile, device)) return;
        try {
          if (localStorage.getItem(DISMISS_KEY) === dismissToken(profile, device)) {
            return;
          }
        } catch {
          // ignore
        }
        setVisible(true);
      } catch {
        // non-critical
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [status]);

  const sync = useCallback(async () => {
    if (!deviceTz) return;
    setSaving(true);
    try {
      const resp = await fetch(withBasePath("/api/account"), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ timezone: deviceTz }),
      });
      if (!resp.ok) return;
      clearTimezoneCache(deviceTz);
      setProfileTz(deviceTz);
      setVisible(false);
      try {
        localStorage.removeItem(DISMISS_KEY);
      } catch {
        // ignore
      }
    } catch {
      // ignore
    } finally {
      setSaving(false);
    }
  }, [deviceTz]);

  const dismiss = useCallback(() => {
    try {
      if (profileTz && deviceTz) {
        localStorage.setItem(DISMISS_KEY, dismissToken(profileTz, deviceTz));
      }
    } catch {
      // ignore
    }
    setVisible(false);
  }, [deviceTz, profileTz]);

  const shown = useBannerSlot("timezone", Boolean(visible && profileTz && deviceTz));
  if (!shown || !visible || !profileTz || !deviceTz) return null;

  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-amber-950">Часовой пояс не совпадает</p>
          <p className="mt-0.5 text-xs text-amber-900/90">
            В профиле — <span className="font-medium">{profileTz}</span>, на устройстве —{" "}
            <span className="font-medium">{deviceTz}</span>. Напоминания идут по поясу профиля.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              className="text-sm font-semibold text-amber-950 underline-offset-2 hover:underline disabled:opacity-60"
              disabled={saving}
              onClick={() => void sync()}
            >
              {saving ? "Сохраняем…" : "Синхронизировать с устройством"}
            </button>
            <Link
              href="/profile"
              className="text-sm font-medium text-amber-900/80 underline-offset-2 hover:underline"
            >
              Профиль
            </Link>
          </div>
        </div>
        <button
          type="button"
          className="shrink-0 text-xs font-semibold text-amber-800/80 hover:text-amber-950"
          onClick={dismiss}
        >
          Скрыть
        </button>
      </div>
    </div>
  );
}
