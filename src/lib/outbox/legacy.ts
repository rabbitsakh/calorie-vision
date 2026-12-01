/**
 * Старые ключи localStorage читаются один раз и переезжают в outbox.
 * Пока ключ на месте, он важнее копии в outbox: так не теряем черновик
 * и не ломаем тесты, которые пишут прежний ключ напрямую.
 */

import { type OutboxQueue, loadOps, replaceQueue } from "@/lib/outbox/store";

type Draft = { id: string; createdAt?: string };

function storage(): Storage | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function readLegacy<T extends Draft>(
  queue: OutboxQueue,
  legacyKey: string,
  accept: (item: unknown) => item is T,
): T[] {
  absorbLegacy(queue, legacyKey, accept);
  return loadOps()
    .filter((row) => row.queue === queue)
    .map((row) => row.item)
    .filter(accept);
}

export function writeLegacy<T extends Draft>(
  queue: OutboxQueue,
  legacyKey: string,
  items: T[],
  limit: number,
  opts?: { silent?: boolean },
): void {
  const sliced = items.slice(-Math.max(1, limit));
  replaceQueue(
    queue,
    sliced.map((item) => ({
      id: item.id,
      createdAt: typeof item.createdAt === "string" ? item.createdAt : undefined,
      item,
    })),
    opts,
  );
  const ls = storage();
  if (!ls) return;
  try {
    ls.removeItem(legacyKey);
  } catch {
    // ключ останется и перечитается в следующий раз
  }
}

function absorbLegacy<T extends Draft>(
  queue: OutboxQueue,
  legacyKey: string,
  accept: (item: unknown) => item is T,
): void {
  const ls = storage();
  if (!ls) return;
  let raw: string | null;
  try {
    raw = ls.getItem(legacyKey);
  } catch {
    return;
  }
  if (raw == null) return;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    try {
      ls.removeItem(legacyKey);
    } catch {
      // ignore
    }
    return;
  }
  if (!Array.isArray(parsed)) {
    try {
      ls.removeItem(legacyKey);
    } catch {
      // ignore
    }
    return;
  }
  writeLegacy(queue, legacyKey, parsed.filter(accept), Math.max(parsed.length, 1), {
    silent: true,
  });
}
