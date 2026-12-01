"use client";

import { useEffect, useState } from "react";
import { withBasePath } from "@/lib/paths";
import {
  readStoredAutoSaveConfident,
  readStoredHaptics,
  readStoredReduceMotion,
  readStoredTheme,
  writeStoredAutoSaveConfident,
  writeStoredHaptics,
  writeStoredTheme,
  type ThemeChoice,
} from "@/lib/ui-prefs";
import { applyUiChrome } from "@/components/ThemeSync";
import { saveHideNumbers, saveReveal, useCalmPrefs } from "@/components/use-calm-prefs";

const THEMES: { id: ThemeChoice; label: string }[] = [
  { id: "system", label: "Системная" },
  { id: "light", label: "Светлая" },
  { id: "dark", label: "Тёмная" },
];

async function pushPrefs(patch: {
  theme?: ThemeChoice;
  haptics?: boolean;
  reduceMotion?: boolean;
  autoSaveConfident?: boolean;
}) {
  try {
    await fetch(withBasePath("/api/ui-prefs"), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
  } catch {
    // локально уже применено
  }
}

export function UiPreferences() {
  const [theme, setTheme] = useState<ThemeChoice>("system");
  const [haptics, setHaptics] = useState(true);
  const [autoSave, setAutoSave] = useState(false);
  const [ready, setReady] = useState(false);
  const calm = useCalmPrefs();

  useEffect(() => {
    setTheme(readStoredTheme() ?? "system");
    setHaptics(readStoredHaptics() !== false);
    setAutoSave(readStoredAutoSaveConfident());
    setReady(true);
    void fetch(withBasePath("/api/ui-prefs"))
      .then(async (resp) => {
        if (!resp.ok) return;
        const data = (await resp.json()) as { autoSaveConfident?: boolean };
        if (typeof data.autoSaveConfident === "boolean") {
          setAutoSave(data.autoSaveConfident);
          writeStoredAutoSaveConfident(data.autoSaveConfident);
        }
      })
      .catch(() => {
        // локальный флаг уже на экране
      });
  }, []);

  function chooseTheme(next: ThemeChoice) {
    setTheme(next);
    writeStoredTheme(next);
    applyUiChrome(next, readStoredReduceMotion() === true);
    void pushPrefs({ theme: next });
  }

  function chooseHaptics(next: boolean) {
    setHaptics(next);
    writeStoredHaptics(next);
    void pushPrefs({ haptics: next });
  }

  return (
    <section className="profile-settings__nested p-4 md:p-5">
      <h2 className="text-base font-semibold text-[var(--foreground)]">Оформление</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">Тема экрана и короткий отклик на действия.</p>
      <div className="mt-4 grid grid-cols-3 gap-2" role="group" aria-label="Тема">
        {THEMES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`min-h-11 rounded-2xl px-2 text-sm font-semibold ${
              theme === item.id
                ? "bg-[var(--accent-fill)] text-[var(--on-accent)]"
                : "bg-[var(--surface-mist)] text-[var(--foreground)]"
            }`}
            aria-pressed={theme === item.id}
            disabled={!ready}
            onClick={() => chooseTheme(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          className="h-5 w-5 rounded border-[var(--border-quiet)] text-[var(--accent)]"
          checked={haptics}
          disabled={!ready}
          onChange={(event) => chooseHaptics(event.target.checked)}
        />
        <span>
          <span className="block text-sm font-medium text-[var(--foreground)]">Вибрация</span>
          <span className="mt-0.5 block text-xs text-[var(--muted)]">
            Короткий отклик при сохранении. На iPhone в браузере его нет.
          </span>
        </span>
      </label>
      <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          className="h-5 w-5 rounded border-[var(--border-quiet)] text-[var(--accent)]"
          checked={autoSave}
          disabled={!ready}
          onChange={(event) => {
            const next = event.target.checked;
            setAutoSave(next);
            writeStoredAutoSaveConfident(next);
            void pushPrefs({ autoSaveConfident: next });
          }}
        />
        <span>
          <span className="block text-sm font-medium text-[var(--foreground)]">
            Сохранять сразу, если уверенность высокая
          </span>
          <span className="mt-0.5 block text-xs text-[var(--muted)]">
            Одно блюдо на фото, без аллергенов. По умолчанию выключено.
          </span>
        </span>
      </label>
      <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          className="h-5 w-5 rounded border-[var(--border-quiet)] text-[var(--accent)]"
          checked={calm.hideNumbers}
          disabled={!ready}
          data-testid="hide-numbers-toggle"
          onChange={(event) => {
            void saveHideNumbers(event.target.checked);
          }}
        />
        <span>
          <span className="block text-sm font-medium text-[var(--foreground)]">Без цифр</span>
          <span className="mt-0.5 block text-xs text-[var(--muted)]">
            Вместо калорий — тарелка и мало / норма / много. Точные числа — по тапу.
          </span>
        </span>
      </label>
      <button
        type="button"
        className="btn btn-secondary mt-3 min-h-11 px-4 text-sm"
        disabled={!ready || calm.revealGym === true && calm.revealQuests === true && calm.revealWardrobe === true}
        onClick={() => void saveReveal("all")}
      >
        Показать всё
      </button>
      <p className="mt-1 text-xs text-[var(--muted)]">Открыть зал, квесты и коллекцию, если они ещё спрятаны.</p>
    </section>
  );
}
