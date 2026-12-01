export const WATER_UNDO_MS = 5000;

export type WaterUndoPlan =
  | { kind: "server"; id: string }
  | { kind: "queue"; id: string };

/** Отмена бьёт по серверной записи или по черновику, который ещё не ушёл. */
export function planWaterUndo(input: {
  serverId?: string | null;
  draftId?: string | null;
}): WaterUndoPlan | null {
  if (input.draftId) return { kind: "queue", id: input.draftId };
  if (input.serverId) return { kind: "server", id: input.serverId };
  return null;
}

export function waterUndoLabel(ml: number): string {
  const amount = Math.round(ml);
  return `+${amount} мл · Отменить`;
}

export function waterTotalAfterRemove(entries: Array<{ id: string; ml: number }>, removeId: string): number {
  return entries.filter((entry) => entry.id !== removeId).reduce((sum, entry) => sum + entry.ml, 0);
}

/** Онлайн-отмена берёт сумму с сервера. Отмена очереди вычитает свой стакан из кэша. */
export function waterCacheAfterUndo(input: {
  kind: "server" | "queue";
  previousTotal: number;
  ml: number;
  serverTotal?: number | null;
}): number {
  if (input.kind === "server" && typeof input.serverTotal === "number" && Number.isFinite(input.serverTotal)) {
    return Math.max(0, Math.round(input.serverTotal));
  }
  return Math.max(0, Math.round(input.previousTotal - input.ml));
}
