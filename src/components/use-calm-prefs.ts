"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { shouldReveal, type RevealSections } from "@/lib/reveal-ui";
import { withBasePath } from "@/lib/paths";
import {
  REVEAL_GYM_STORAGE_KEY,
  REVEAL_QUESTS_STORAGE_KEY,
  REVEAL_WARDROBE_STORAGE_KEY,
  readStoredHideNumbers,
  readStoredRevealAll,
  readStoredRevealFlag,
  reconcileBool,
  writeStoredHideNumbers,
  writeStoredRevealAll,
  writeStoredRevealFlag,
} from "@/lib/ui-prefs";

export type CalmSnapshot = {
  hideNumbers: boolean;
  /** null — ещё не знаем, вкладку не прячем. */
  revealGym: boolean | null;
  revealQuests: boolean | null;
  revealWardrobe: boolean | null;
};

type ServerPrefs = {
  hideNumbers?: boolean | null;
  revealAll?: boolean | null;
  revealedGym?: boolean;
  revealedQuests?: boolean;
  revealedWardrobe?: boolean;
  revealFacts?: {
    daysWithEntries: number;
    completedWorkouts: number;
    collectionItems: number;
    openedChests: number;
    hasLeaf?: boolean;
    activeDays?: number;
  };
  reveal?: RevealSections;
};

let snapshot: CalmSnapshot = {
  hideNumbers: false,
  revealGym: null,
  revealQuests: null,
  revealWardrobe: null,
};

const listeners = new Set<() => void>();
let refreshEpoch = 0;

function emit() {
  for (const listener of listeners) listener();
}

export function getCalmSnapshot(): CalmSnapshot {
  return snapshot;
}

export function patchCalm(patch: Partial<CalmSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  emit();
}

export function subscribeCalm(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function applyStored() {
  const hide = readStoredHideNumbers();
  const revealAll = readStoredRevealAll();
  const gym = readStoredRevealFlag(REVEAL_GYM_STORAGE_KEY);
  const quests = readStoredRevealFlag(REVEAL_QUESTS_STORAGE_KEY);
  const wardrobe = readStoredRevealFlag(REVEAL_WARDROBE_STORAGE_KEY);
  patchCalm({
    hideNumbers: hide === true,
    revealGym: revealAll || gym === true ? true : gym,
    revealQuests: revealAll || quests === true ? true : quests,
    revealWardrobe: revealAll || wardrobe === true ? true : wardrobe,
  });
}

function rememberReveal(sections: RevealSections) {
  writeStoredRevealFlag(REVEAL_GYM_STORAGE_KEY, sections.gym);
  writeStoredRevealFlag(REVEAL_QUESTS_STORAGE_KEY, sections.quests);
  writeStoredRevealFlag(REVEAL_WARDROBE_STORAGE_KEY, sections.wardrobe);
  patchCalm({
    revealGym: sections.gym,
    revealQuests: sections.quests,
    revealWardrobe: sections.wardrobe,
  });
}

export async function refreshCalmFromServer() {
  const ticket = ++refreshEpoch;
  try {
    const response = await fetch(withBasePath("/api/ui-prefs"), { cache: "no-store" });
    if (!response.ok || ticket !== refreshEpoch) return;
    const data = (await response.json()) as ServerPrefs;
    const hide = reconcileBool(readStoredHideNumbers(), data.hideNumbers ?? null, false);
    writeStoredHideNumbers(hide);
    const revealAll = reconcileBool(readStoredRevealAll(), data.revealAll ?? null, false);
    writeStoredRevealAll(revealAll);
    const facts = data.revealFacts;
    const sections = facts
      ? shouldReveal({
          ...facts,
          revealAll,
          revealedGym: data.revealedGym === true || readStoredRevealFlag(REVEAL_GYM_STORAGE_KEY) === true,
          revealedQuests: data.revealedQuests === true || readStoredRevealFlag(REVEAL_QUESTS_STORAGE_KEY) === true,
          revealedWardrobe:
            data.revealedWardrobe === true || readStoredRevealFlag(REVEAL_WARDROBE_STORAGE_KEY) === true,
        })
      : data.reveal;
    if (ticket !== refreshEpoch) return;
    patchCalm({ hideNumbers: hide });
    if (sections) rememberReveal(sections);
  } catch {
    // локальный кэш уже на экране
  }
}

async function pushPrefs(patch: Record<string, boolean>) {
  refreshEpoch += 1;
  try {
    await fetch(withBasePath("/api/ui-prefs"), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
  } catch {
    // локально уже применено
  }
}

export async function saveHideNumbers(next: boolean) {
  writeStoredHideNumbers(next);
  patchCalm({ hideNumbers: next });
  await pushPrefs({ hideNumbers: next });
}

export async function saveReveal(section: "gym" | "quests" | "wardrobe" | "all") {
  if (section === "all") {
    writeStoredRevealAll(true);
    rememberReveal({ gym: true, quests: true, wardrobe: true });
    await pushPrefs({ revealAll: true });
    return;
  }
  if (section === "gym") {
    writeStoredRevealFlag(REVEAL_GYM_STORAGE_KEY, true);
    patchCalm({ revealGym: true });
    await pushPrefs({ revealedGym: true });
    return;
  }
  if (section === "quests") {
    writeStoredRevealFlag(REVEAL_QUESTS_STORAGE_KEY, true);
    patchCalm({ revealQuests: true });
    await pushPrefs({ revealedQuests: true });
    return;
  }
  writeStoredRevealFlag(REVEAL_WARDROBE_STORAGE_KEY, true);
  patchCalm({ revealWardrobe: true });
  await pushPrefs({ revealedWardrobe: true });
}

export function useCalmPrefs(): CalmSnapshot {
  const [snap, setSnap] = useState(snapshot);
  useLayoutEffect(() => {
    applyStored();
    setSnap(getCalmSnapshot());
    return subscribeCalm(() => setSnap(getCalmSnapshot()));
  }, []);
  useEffect(() => {
    void refreshCalmFromServer();
  }, []);
  return snap;
}
