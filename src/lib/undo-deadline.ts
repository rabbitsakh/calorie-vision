export type UndoSlot = {
  expiresAt: number;
};

/** Ближайший ещё не наступивший момент, когда отмену надо подтвердить. */
export function nextUndoDeadline(slots: readonly UndoSlot[], now: number): number | null {
  let next: number | null = null;
  for (const slot of slots) {
    if (slot.expiresAt <= now) continue;
    if (next == null || slot.expiresAt < next) next = slot.expiresAt;
  }
  return next;
}
