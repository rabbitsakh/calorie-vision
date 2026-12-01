/**
 * Shopping list lives in localStorage and works offline.
 * This flag tracks whether the local copy still needs a successful PUT
 * to the server (Wave J — offline queue completeness).
 *
 * Count is 0|1: the list is already local; the badge means “needs sync”.
 */

import { readLegacy, writeLegacy } from "@/lib/outbox/legacy";
import { loadOps } from "@/lib/outbox/store";

export const SHOPPING_SYNC_DIRTY_KEY = "cv-shopping-sync-dirty-v1";
const SHOPPING_SYNC_ID = "shopping-sync";

type ShoppingSyncItem = { id: string; kind: "shopping-sync"; createdAt: string };

type Listener = () => void;

const listeners = new Set<Listener>();

export function subscribeShoppingSyncDraft(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notify(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // ignore
    }
  }
}

function storage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function isShoppingItem(item: unknown): item is ShoppingSyncItem {
  if (item == null || typeof item !== "object") return false;
  const row = item as ShoppingSyncItem;
  return row.kind === "shopping-sync" && typeof row.id === "string";
}

function absorbShoppingFlag(): void {
  const store = storage();
  if (!store) return;
  let raw: string | null = null;
  try {
    raw = store.getItem(SHOPPING_SYNC_DIRTY_KEY);
  } catch {
    return;
  }
  if (raw == null) return;
  if (raw !== "1") {
    try {
      store.removeItem(SHOPPING_SYNC_DIRTY_KEY);
    } catch {
      // ignore
    }
    return;
  }
  const already = loadOps().some((row) => row.queue === "shopping" && row.id === SHOPPING_SYNC_ID);
  if (!already) {
    writeLegacy(
      "shopping",
      SHOPPING_SYNC_DIRTY_KEY,
      [
        {
          id: SHOPPING_SYNC_ID,
          kind: "shopping-sync" as const,
          createdAt: new Date().toISOString(),
        },
      ],
      1,
      { silent: true },
    );
    return;
  }
  try {
    store.removeItem(SHOPPING_SYNC_DIRTY_KEY);
  } catch {
    // ignore
  }
}

export function isShoppingSyncDirty(): boolean {
  absorbShoppingFlag();
  return readLegacy("shopping", SHOPPING_SYNC_DIRTY_KEY, isShoppingItem).length > 0;
}

export function countShoppingSyncDrafts(): number {
  return isShoppingSyncDirty() ? 1 : 0;
}

export function markShoppingSyncDirty(): void {
  writeLegacy(
    "shopping",
    SHOPPING_SYNC_DIRTY_KEY,
    [{ id: SHOPPING_SYNC_ID, kind: "shopping-sync" as const, createdAt: new Date().toISOString() }],
    1,
  );
  notify();
}

export function clearShoppingSyncDirty(): void {
  writeLegacy("shopping", SHOPPING_SYNC_DIRTY_KEY, [], 1);
  notify();
}
