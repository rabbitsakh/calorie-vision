export type MotionSlot = "mascot" | "chest" | "none";

/**
 * На «Сегодня» в простое живёт что-то одно.
 * Церемония сундука важнее маскота. Иначе маскот, если он на экране.
 */
export function chooseIdleMotion(input: {
  reduced: boolean;
  mascotOnScreen: boolean;
  chestCeremony: boolean;
}): MotionSlot {
  if (input.reduced) return "none";
  if (input.chestCeremony) return "chest";
  if (input.mascotOnScreen) return "mascot";
  return "chest";
}

const ceremonyListeners = new Set<(on: boolean) => void>();

export function setChestCeremony(on: boolean): void {
  for (const listener of ceremonyListeners) listener(on);
}

export function subscribeChestCeremony(listener: (on: boolean) => void): () => void {
  ceremonyListeners.add(listener);
  return () => {
    ceremonyListeners.delete(listener);
  };
}

export function isReducedMotion(): boolean {
  if (typeof document === "undefined") return false;
  if (document.documentElement.classList.contains("reduce-motion")) return true;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}
