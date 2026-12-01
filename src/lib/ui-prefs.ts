export const THEME_STORAGE_KEY = "cv-theme";
export const HAPTICS_STORAGE_KEY = "cv-haptics";
export const REDUCE_MOTION_STORAGE_KEY = "cv-reduce-motion";
export const AUTO_SAVE_CONFIDENT_KEY = "cv-auto-save-confident";
export const HIDE_NUMBERS_STORAGE_KEY = "cv-hide-numbers";
export const REVEAL_ALL_STORAGE_KEY = "cv-reveal-all";
export const REVEAL_GYM_STORAGE_KEY = "cv-reveal-gym";
export const REVEAL_QUESTS_STORAGE_KEY = "cv-reveal-quests";
export const REVEAL_WARDROBE_STORAGE_KEY = "cv-reveal-wardrobe";

export const THEME_COLOR_LIGHT = "#fff7ef";
export const THEME_COLOR_DARK = "#14110f";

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

/** null — ключ ещё не записан, сервер не побеждает. */
export function readHideNumbersFromUiPrefs(json: unknown): boolean | null {
  if (!json || typeof json !== "object" || Array.isArray(json)) return null;
  const value = (json as { hideNumbers?: unknown }).hideNumbers;
  return typeof value === "boolean" ? value : null;
}

export function readRevealAllFromUiPrefs(json: unknown): boolean | null {
  if (!json || typeof json !== "object" || Array.isArray(json)) return null;
  const value = (json as { revealAll?: unknown }).revealAll;
  return typeof value === "boolean" ? value : null;
}

export function readRevealedFlag(json: unknown, key: "revealedGym" | "revealedQuests" | "revealedWardrobe"): boolean {
  if (!json || typeof json !== "object" || Array.isArray(json)) return false;
  return (json as Record<string, unknown>)[key] === true;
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
    hideNumbers?: boolean;
    revealAll?: boolean;
    revealedGym?: boolean;
    revealedQuests?: boolean;
    revealedWardrobe?: boolean;
    streakPauses?: unknown;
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
  if (typeof patch.hideNumbers === "boolean") base.hideNumbers = patch.hideNumbers;
  if (typeof patch.revealAll === "boolean") base.revealAll = patch.revealAll;
  if (typeof patch.revealedGym === "boolean") base.revealedGym = patch.revealedGym;
  if (typeof patch.revealedQuests === "boolean") base.revealedQuests = patch.revealedQuests;
  if (typeof patch.revealedWardrobe === "boolean") base.revealedWardrobe = patch.revealedWardrobe;
  if (patch.streakPauses !== undefined) base.streakPauses = patch.streakPauses;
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

export function readStoredHideNumbers(): boolean | null {
  const raw = storage()?.getItem(HIDE_NUMBERS_STORAGE_KEY);
  if (raw === "1") return true;
  if (raw === "0") return false;
  return null;
}

export function writeStoredHideNumbers(enabled: boolean): void {
  storage()?.setItem(HIDE_NUMBERS_STORAGE_KEY, enabled ? "1" : "0");
}

export function readStoredRevealAll(): boolean {
  return storage()?.getItem(REVEAL_ALL_STORAGE_KEY) === "1";
}

export function writeStoredRevealAll(enabled: boolean): void {
  storage()?.setItem(REVEAL_ALL_STORAGE_KEY, enabled ? "1" : "0");
}

export function readStoredRevealFlag(key: string): boolean | null {
  const raw = storage()?.getItem(key);
  if (raw === "1") return true;
  if (raw === "0") return false;
  return null;
}

export function writeStoredRevealFlag(key: string, shown: boolean): void {
  storage()?.setItem(key, shown ? "1" : "0");
}

/** Блокирующий скрипт в head: тема до первой отрисовки. */
export function themeBootSource(): string {
  return `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t!=="light"&&t!=="dark")t="system";var root=document.documentElement;root.setAttribute("data-theme",t);var dark=t==="dark"||(t!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);root.classList.toggle("theme-dark",dark);root.style.colorScheme=dark?"dark":"light";root.classList.toggle("reduce-motion",localStorage.getItem("${REDUCE_MOTION_STORAGE_KEY}")==="1");var color=dark?"${THEME_COLOR_DARK}":"${THEME_COLOR_LIGHT}";var metas=document.querySelectorAll('meta[name="theme-color"]');if(!metas.length){var created=document.createElement("meta");created.setAttribute("name","theme-color");document.head.appendChild(created);metas=[created];}metas.forEach(function(node){node.setAttribute("content",color);node.removeAttribute("media");});root.setAttribute("data-boot-bg",getComputedStyle(root).getPropertyValue("--background").trim());}catch(e){}})();`;
}
