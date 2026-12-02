"use client";

import { useEffect, useState } from "react";
import { applyUiChrome } from "@/components/ThemeSync";
import {
  readChestSoundPref,
  readChestVibrationPref,
  setChestSoundEnabled,
  setChestVibrationEnabled,
} from "@/lib/chest-sfx";
import {
  isGamificationQuiet,
  readStoredGamificationQuiet,
  reconcileGamificationQuiet,
  setGamificationQuiet,
} from "@/lib/gamification-quiet";
import { withBasePath } from "@/lib/paths";
import { readStoredReduceMotion, readStoredTheme, writeStoredReduceMotion } from "@/lib/ui-prefs";

/**
 * Profile toggle: soft mode — fewer fullscreen celebrations and quieter save cheer.
 * Backed by existing `gamificationQuiet` localStorage flag.
 */
export function GamificationQuietToggle() {
  const [quiet, setQuiet] = useState(false);
  const [chestSound, setChestSound] = useState(true);
  const [chestVibration, setChestVibration] = useState(true);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setQuiet(isGamificationQuiet());
    setChestSound(readChestSoundPref());
    setChestVibration(readChestVibrationPref());
    setReduceMotion(readStoredReduceMotion() === true);
    setReady(true);
    let cancelled = false;
    void fetch(withBasePath("/api/ui-prefs"))
      .then(async (response) => (response.ok ? response.json() : null))
      .then((data: { gamificationQuiet?: unknown } | null) => {
        if (cancelled || !data) return;
        const quiet = reconcileGamificationQuiet(
          readStoredGamificationQuiet(),
          typeof data.gamificationQuiet === "boolean" ? data.gamificationQuiet : null,
        );
        setGamificationQuiet(quiet);
        setQuiet(quiet);
      })
      .catch(() => {
        // остаётся кэш
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function handleChange(next: boolean) {
    setQuiet(next);
    setGamificationQuiet(next);
    void fetch(withBasePath("/api/ui-prefs"), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ gamificationQuiet: next }),
    }).catch(() => {
      // локальный кэш уже записан
    });
  }

  return (
    <section className="profile-settings__nested p-4 md:p-5">
      <h2 className="text-base font-semibold text-[var(--foreground)]">Празднования</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">
        По умолчанию тихо: без полноэкранных сцен. Сундуки и награды всё равно
        начисляются — короткий тост и запись в коллекции.
      </p>
      <label className="mt-4 flex min-h-11 cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          className="mt-1 h-5 w-5 rounded border-[var(--border-quiet)] text-[var(--accent)] focus:ring-[var(--accent)]"
          checked={reduceMotion}
          disabled={!ready}
          onChange={(event) => {
            const next = event.target.checked;
            setReduceMotion(next);
            writeStoredReduceMotion(next);
            applyUiChrome(readStoredTheme() ?? "system", next);
            void fetch(withBasePath("/api/ui-prefs"), {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ reduceMotion: next }),
            }).catch(() => {
              // локально уже включено
            });
          }}
        />
        <span>
          <span className="block text-sm font-medium text-[var(--foreground)]">Меньше движения</span>
          <span className="mt-0.5 block text-xs text-[var(--muted)]">
            Без бесконечных анимаций и полноэкранных вспышек. Как системная настройка «уменьшить движение».
          </span>
        </span>
      </label>
      <label className="mt-4 flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          className="mt-1 h-5 w-5 rounded border-[var(--border-quiet)] text-[var(--accent)] focus:ring-[var(--accent)]"
          checked={!quiet}
          disabled={!ready}
          onChange={(event) => handleChange(!event.target.checked)}
        />
        <span>
          <span className="block text-sm font-medium text-[var(--foreground)]">Показывать празднования</span>
          <span className="mt-0.5 block text-xs text-[var(--muted)]">
            Полноэкранные сцены и звуки при вехах. Награды открываются в любом режиме.
          </span>
        </span>
      </label>
      <label className="mt-4 flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          className="mt-1 h-4 w-4 rounded border-[rgba(13,115,119,0.22)] text-[var(--accent)] focus:ring-[var(--accent)]"
          checked={chestSound}
          disabled={!ready}
          onChange={(event) => {
            const next = event.target.checked;
            setChestSound(next);
            setChestSoundEnabled(next);
          }}
        />
        <span>
          <span className="block text-sm font-medium text-[var(--foreground)]">Звук сундука</span>
          <span className="mt-0.5 block text-xs text-[var(--muted)]">
            Тап, открытие и награда. Включён отдельно от остальных празднований.
          </span>
        </span>
      </label>
      <label className="mt-4 flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          className="mt-1 h-4 w-4 rounded border-[rgba(13,115,119,0.22)] text-[var(--accent)] focus:ring-[var(--accent)]"
          checked={chestVibration}
          disabled={!ready}
          onChange={(event) => {
            const next = event.target.checked;
            setChestVibration(next);
            setChestVibrationEnabled(next);
          }}
        />
        <span>
          <span className="block text-sm font-medium text-[var(--foreground)]">Вибрация сундука</span>
          <span className="mt-0.5 block text-xs text-[var(--muted)]">
            Короткие импульсы при открытии. На iPhone вибрации нет.
          </span>
        </span>
      </label>
    </section>
  );
}
