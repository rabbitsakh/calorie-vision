"use client";

import { useSession } from "next-auth/react";
import { useEffect } from "react";
import {
  readStoredGamificationQuiet,
  reconcileGamificationQuiet,
  setGamificationQuiet,
} from "@/lib/gamification-quiet";
import { withBasePath } from "@/lib/paths";
import {
  parseThemeChoice,
  readStoredHaptics,
  readStoredReduceMotion,
  readStoredTheme,
  reconcileBool,
  reconcileTheme,
  resolveTheme,
  themeColorFor,
  writeStoredHaptics,
  writeStoredReduceMotion,
  writeStoredTheme,
  type ThemeChoice,
} from "@/lib/ui-prefs";

export function applyUiChrome(choice: ThemeChoice, reduceMotion: boolean): void {
  const root = document.documentElement;
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const resolved = resolveTheme(choice, systemDark);
  root.setAttribute("data-theme", choice);
  root.classList.toggle("theme-dark", resolved === "dark");
  root.style.colorScheme = resolved;
  root.classList.toggle("reduce-motion", reduceMotion);
  const color = themeColorFor(resolved);
  const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  if (metas.length === 0) {
    const created = document.createElement("meta");
    created.name = "theme-color";
    created.content = color;
    document.head.appendChild(created);
  } else {
    metas.forEach((node) => {
      node.content = color;
      node.removeAttribute("media");
    });
  }
}

/** Держит data-theme и «меньше движения» в синхроне с localStorage, ОС и профилем. */
export function ThemeSync() {
  const { status } = useSession();
  useEffect(() => {
    const applyLocal = () => {
      applyUiChrome(readStoredTheme() ?? "system", readStoredReduceMotion() === true);
    };
    applyLocal();
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onMedia = () => {
      if ((readStoredTheme() ?? "system") === "system") applyLocal();
    };
    media.addEventListener("change", onMedia);

    if (status !== "authenticated") {
      return () => {
        media.removeEventListener("change", onMedia);
      };
    }
    let cancelled = false;
    void fetch(withBasePath("/api/ui-prefs"))
      .then(async (response) => {
        if (!response.ok) return null;
        return (await response.json()) as {
          theme?: unknown;
          haptics?: unknown;
          reduceMotion?: unknown;
          gamificationQuiet?: unknown;
        };
      })
      .then((data) => {
        if (cancelled || !data) return;
        const theme = reconcileTheme(readStoredTheme(), parseThemeChoice(data.theme));
        const haptics = reconcileBool(
          readStoredHaptics(),
          typeof data.haptics === "boolean" ? data.haptics : null,
          true,
        );
        const reduceMotion = reconcileBool(
          readStoredReduceMotion(),
          typeof data.reduceMotion === "boolean" ? data.reduceMotion : null,
          false,
        );
        writeStoredTheme(theme);
        writeStoredHaptics(haptics);
        writeStoredReduceMotion(reduceMotion);
        const quiet = reconcileGamificationQuiet(
          readStoredGamificationQuiet(),
          typeof data.gamificationQuiet === "boolean" ? data.gamificationQuiet : null,
        );
        setGamificationQuiet(quiet);
        applyUiChrome(theme, reduceMotion);
      })
      .catch(() => {
        // гость или сеть: остаётся локальный выбор
      });

    return () => {
      cancelled = true;
      media.removeEventListener("change", onMedia);
    };
  }, [status]);

  return null;
}
