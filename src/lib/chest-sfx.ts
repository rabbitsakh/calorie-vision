/**
 * Звук и вибрация сундука — два независимых переключателя.
 * Звук: localStorage chestSound, по умолчанию включён.
 * Вибрация: localStorage chestVibration, по умолчанию включена,
 * и ещё глобальный cv-haptics, и только Android.
 */

import { toDateKey } from "@/lib/dates";
import { detectHapticPlatform } from "@/lib/haptics";
import { isReducedMotion } from "@/lib/motion-budget";
import { isSoftCelebrationsMutedToday } from "@/lib/soft-celebration";
import { readStoredHaptics } from "@/lib/ui-prefs";
import type { ArtRarity } from "@/lib/chest-art";

const SOUND_KEY = "chestSound";
const VIBRATION_KEY = "chestVibration";

export type ChestCue = "tap" | "rise" | "open" | "reward" | "land";

let audio: AudioContext | null = null;

export function readChestSoundPref(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(SOUND_KEY) !== "0";
  } catch {
    return true;
  }
}

export function isChestSoundEnabled(): boolean {
  if (!readChestSoundPref()) return false;
  return !isSoftCelebrationsMutedToday(toDateKey(new Date()));
}

export function setChestSoundEnabled(on: boolean): void {
  try {
    window.localStorage.setItem(SOUND_KEY, on ? "1" : "0");
  } catch {
    // приватный режим
  }
}

export function readChestVibrationPref(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(VIBRATION_KEY) !== "0";
  } catch {
    return true;
  }
}

export function setChestVibrationEnabled(on: boolean): void {
  try {
    window.localStorage.setItem(VIBRATION_KEY, on ? "1" : "0");
  } catch {
    // приватный режим
  }
}

/** Вибрация сундука жива только если её не выключили, глобальный отклик включён и это Android. */
export function isChestVibrationEnabled(): boolean {
  if (!readChestVibrationPref()) return false;
  if (readStoredHaptics() === false) return false;
  if (typeof navigator === "undefined") return false;
  if (detectHapticPlatform(navigator.userAgent) !== "android") return false;
  return typeof navigator.vibrate === "function";
}

function context(): AudioContext | null {
  if (!isChestSoundEnabled()) return null;
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!audio || audio.state === "closed") audio = new AC();
  void audio.resume();
  return audio;
}

function tone(
  ctx: AudioContext,
  start: number,
  frequency: number,
  duration: number,
  gainPeak: number,
  type: OscillatorType = "sine",
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, Math.min(0.09, gainPeak)), start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

/** Целый тон вверх. common = 0, rare = 1, epic = 2. */
function shiftFreq(frequency: number, steps: number): number {
  return frequency * 2 ** (steps / 6);
}

function toneSteps(rarity: ArtRarity): number {
  if (rarity === "rare") return 1;
  if (rarity === "epic") return 2;
  return 0;
}

function playTones(ctx: AudioContext, kind: ChestCue, rarity: ArtRarity) {
  const now = ctx.currentTime;
  if (rarity === "gold") {
    const bells = [523, 659, 784, 1046, 1318];
    bells.forEach((frequency, index) => {
      tone(ctx, now + index * 0.07, frequency, index === bells.length - 1 ? 0.22 : 0.1, 0.07, "triangle");
    });
    return;
  }
  const steps = toneSteps(rarity);
  const f = (frequency: number) => shiftFreq(frequency, steps);
  if (kind === "tap") {
    tone(ctx, now, f(180), 0.05, 0.05, "square");
    tone(ctx, now, f(640), 0.07, 0.04);
  } else if (kind === "rise") {
    tone(ctx, now, f(392), 0.08, 0.05);
    tone(ctx, now + 0.08, f(494), 0.09, 0.06);
    tone(ctx, now + 0.16, f(587), 0.12, 0.07, "triangle");
  } else if (kind === "open") {
    tone(ctx, now, f(523), 0.12, 0.07, "triangle");
    tone(ctx, now + 0.08, f(659), 0.14, 0.08, "triangle");
    tone(ctx, now + 0.16, f(784), 0.22, 0.09, "triangle");
  } else if (kind === "land") {
    tone(ctx, now, f(880), 0.05, 0.04, "triangle");
  } else {
    tone(ctx, now, f(523), 0.1, 0.06);
    tone(ctx, now + 0.1, f(659), 0.12, 0.07);
    tone(ctx, now + 0.2, f(784), 0.14, 0.08, "triangle");
    tone(ctx, now + 0.32, f(1046), 0.22, 0.07, "triangle");
  }
}

export function vibrationPattern(kind: ChestCue, rarity: ArtRarity, reduced: boolean): number[] | null {
  if (reduced) return kind === "reward" ? [10] : null;
  if (kind === "tap") return [12];
  if (kind === "rise") return [18, 30, 26, 36, 30];
  if (kind === "open") return [26, 40, 30, 70, 46];
  if (kind === "land") return [8];
  if (rarity === "gold") return [26, 30, 26, 30, 26, 30, 90];
  if (rarity === "epic") return [22, 30, 22, 30, 22, 60];
  if (rarity === "rare") return [18, 28, 18, 28, 18];
  return [14, 24, 16];
}

export function playChestCue(kind: ChestCue, rarity: ArtRarity = "common"): void {
  try {
    if (isChestSoundEnabled()) {
      const ctx = context();
      if (ctx) playTones(ctx, kind, rarity);
    }
  } catch {
    // автозапуск или нет AudioContext
  }

  try {
    if (!isChestVibrationEnabled()) return;
    const pattern = vibrationPattern(kind, rarity, isReducedMotion());
    if (pattern) navigator.vibrate(pattern);
  } catch {
    // вибрации нет
  }
}

export function stopChestAudio(): void {
  const current = audio;
  audio = null;
  if (current && current.state !== "closed") void current.close();
  try {
    navigator.vibrate?.(0);
  } catch {
    // ignore
  }
}
