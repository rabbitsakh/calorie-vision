/**
 * Десять поглаживаний подряд считаются на клиенте.
 * Сервер один раз записывает выдачу и повторно её не забирает.
 */

import { advancePetChain, type PetChain } from "@/lib/mascot-secrets";
import { claimBelovedSecret } from "@/lib/wardrobe-client";

const KEY = "cv.mascot.beloved";

type StoredChain = PetChain & { sent?: boolean };

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function readChain(): StoredChain | null {
  const raw = storage()?.getItem(KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as StoredChain;
    if (!parsed || !Number.isFinite(parsed.count) || !Number.isFinite(parsed.lastAt)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeChain(chain: StoredChain): void {
  storage()?.setItem(KEY, JSON.stringify(chain));
}

export function registerBelovedPet(now = Date.now()): void {
  const prev = readChain();
  const { chain, ready } = advancePetChain(prev, now);
  const sent = Boolean(ready && (prev?.sent || false));
  const next: StoredChain = { ...chain, sent: ready ? true : false };
  writeChain(next);
  if (!ready || sent) return;
  void claimBelovedSecret().then((ok) => {
    if (ok) return;
    const current = readChain();
    if (!current) return;
    writeChain({ ...current, sent: false });
  });
}
