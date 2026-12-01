export const THEME_STORAGE_KEY = "cv-theme";
export const HAPTICS_STORAGE_KEY = "cv-haptics";
export const REDUCE_MOTION_STORAGE_KEY = "cv-reduce-motion";
export const AUTO_SAVE_CONFIDENT_KEY = "cv-auto-save-confident";

export const THEME_COLOR_LIGHT = "#f5f3ee";
export const THEME_COLOR_DARK = "#101816";

export type ThemeChoice = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

const THEME_CHOICES: readonly ThemeChoice[] = ["system", "light", "dark"];

export function parseThemeChoice(raw: unknown): ThemeChoice | null {
  return THEME_CHOICES.includes(raw as ThemeChoice) ? (raw as ThemeChoice) : null;
}

export function readThemeFromUiPrefs(json: unknown): ThemeChoice | null {
  if (!json || typeof json !== "object" || Array.isArray(json)) return null;
  return parseThemeChoice((json as { theme?: unknown }).theme);
}

export function readHapticsFromUiPrefs(json: unknown): boolean | null {
  if (!json || typeof json !== "object" || Array.isArray(json)) return null;
  const value = (json as { haptics?: unknown }).haptics;
  return typeof value === "boolean" ? value : null;
}

export function readReduceMotionFromUiPrefs(json: unknown): boolean | null {
  if (!json || typeof json !== "object" || Array.isArray(json)) return null;
  const value = (json as { reduceMotion?: unknown }).reduceMotion;
  return typeof value === "boolean" ? value : null;
}

/** Нет ключа — настройка выключена. */
export function readAutoSaveConfidentFromUiPrefs(json: unknown): boolean {
  if (!json || typeof json !== "object" || Array.isArray(json)) return false;
  return (json as { autoSaveConfident?: unknown }).autoSaveConfident === true;
}

/** Системная тема смотрит на ОС. Явный выбор её перекрывает. */
export function resolveTheme(choice: ThemeChoice, systemDark: boolean): ResolvedTheme {
  if (choice === "dark") return "dark";
  if (choice === "light") return "light";
  return systemDark ? "dark" : "light";
}

export function themeColorFor(resolved: ResolvedTheme): string {
  return resolved === "dark" ? THEME_COLOR_DARK : THEME_COLOR_LIGHT;
}

/** Неизвестный ключ не затирает воду и остальные поля JSON. */
export function mergeUiPrefs(
  json: unknown,
  patch: {
    theme?: ThemeChoice;
    haptics?: boolean;
    reduceMotion?: boolean;
    gamificationQuiet?: boolean;
    autoSaveConfident?: boolean;
  },
): Record<string, unknown> {
  const base =
    json && typeof json === "object" && !Array.isArray(json)
      ? { ...(json as Record<string, unknown>) }
      : {};
  if (patch.theme) base.theme = patch.theme;
  if (typeof patch.haptics === "boolean") base.haptics = patch.haptics;
  if (typeof patch.reduceMotion === "boolean") base.reduceMotion = patch.reduceMotion;
  if (typeof patch.gamificationQuiet === "boolean") base.gamificationQuiet = patch.gamificationQuiet;
  if (typeof patch.autoSaveConfident === "boolean") base.autoSaveConfident = patch.autoSaveConfident;
  return base;
}

/**
 * Сервер побеждает, только если ключ уже записан.
 * Пустое значение не сбрасывает локальный выбор.
 */
export function reconcileTheme(local: ThemeChoice | null, remote: ThemeChoice | null): ThemeChoice {
  return remote ?? local ?? "system";
}

export function reconcileBool(
  local: boolean | null,
  remote: boolean | null,
  fallback: boolean,
): boolean {
  if (remote != null) return remote;
  if (local != null) return local;
  return fallback;
}

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function readStoredTheme(): ThemeChoice | null {
  const raw = storage()?.getItem(THEME_STORAGE_KEY);
  return parseThemeChoice(raw);
}

export function readStoredHaptics(): boolean | null {
  const raw = storage()?.getItem(HAPTICS_STORAGE_KEY);
  if (raw === "0") return false;
  if (raw === "1") return true;
  return null;
}

export function readStoredReduceMotion(): boolean | null {
  const raw = storage()?.getItem(REDUCE_MOTION_STORAGE_KEY);
  if (raw === "1") return true;
  if (raw === "0") return false;
  return null;
}

export function writeStoredTheme(choice: ThemeChoice): void {
  storage()?.setItem(THEME_STORAGE_KEY, choice);
}

export function writeStoredHaptics(enabled: boolean): void {
  storage()?.setItem(HAPTICS_STORAGE_KEY, enabled ? "1" : "0");
}

export function writeStoredReduceMotion(enabled: boolean): void {
  storage()?.setItem(REDUCE_MOTION_STORAGE_KEY, enabled ? "1" : "0");
}

export function readStoredAutoSaveConfident(): boolean {
  return storage()?.getItem(AUTO_SAVE_CONFIDENT_KEY) === "1";
}

export function writeStoredAutoSaveConfident(enabled: boolean): void {
  storage()?.setItem(AUTO_SAVE_CONFIDENT_KEY, enabled ? "1" : "0");
}

/** Блокирующий скрипт в head: тема до первой отрисовки. */
export function themeBootSource(): string {
  return `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t!=="light"&&t!=="dark")t="system";var root=document.documentElement;root.setAttribute("data-theme",t);var dark=t==="dark"||(t!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);root.classList.toggle("theme-dark",dark);root.style.colorScheme=dark?"dark":"light";root.classList.toggle("reduce-motion",localStorage.getItem("${REDUCE_MOTION_STORAGE_KEY}")==="1");var color=dark?"${THEME_COLOR_DARK}":"${THEME_COLOR_LIGHT}";var metas=document.querySelectorAll('meta[name="theme-color"]');if(!metas.length){var created=document.createElement("meta");created.setAttribute("name","theme-color");document.head.appendChild(created);metas=[created];}metas.forEach(function(node){node.setAttribute("content",color);node.removeAttribute("media");});root.setAttribute("data-boot-bg",getComputedStyle(root).getPropertyValue("--background").trim());}catch(e){}})();`;
}
