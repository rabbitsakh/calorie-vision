import { readStoredHaptics } from "./ui-prefs.ts";

export type HapticPlatform = "android" | "ios" | "other";

/** На iOS PWA вибрации нет. Плагин Capacitor Haptics в проект не подключён. */
export function detectHapticPlatform(userAgent: string): HapticPlatform {
  if (/Android/i.test(userAgent)) return "android";
  if (/iPhone|iPad|iPod/i.test(userAgent)) return "ios";
  return "other";
}

export function canPulseHaptic(input: { enabled: boolean; platform: HapticPlatform }): boolean {
  if (!input.enabled) return false;
  return input.platform === "android";
}

/**
 * Кнопка вибрации в сцене сундука.
 * На Android видна, даже если WebView ещё не отдал navigator.vibrate.
 * На iOS по-прежнему скрыта.
 */
export function shouldShowChestVibrationButton(userAgent: string, vibrateAvailable: boolean): boolean {
  const platform = detectHapticPlatform(userAgent);
  if (platform === "ios") return false;
  if (platform === "android") return true;
  return vibrateAvailable;
}

export function triggerHaptic(deps?: {
  enabled?: boolean;
  userAgent?: string;
  vibrate?: (duration: number) => void;
}): boolean {
  const enabled = deps?.enabled ?? readStoredHaptics() !== false;
  const userAgent = deps?.userAgent ?? (typeof navigator !== "undefined" ? navigator.userAgent : "");
  if (!canPulseHaptic({ enabled, platform: detectHapticPlatform(userAgent) })) return false;
  const vibrate =
    deps?.vibrate ??
    (typeof navigator !== "undefined" && typeof navigator.vibrate === "function"
      ? (duration: number) => {
          navigator.vibrate(duration);
        }
      : undefined);
  if (!vibrate) return false;
  vibrate(10);
  return true;
}
