/**
 * Одна чистая шкала сцены открытия. Компонент ставит data-phase по полю at.
 * Конец полной сцены ≤ 3300 мс, урезанной ≤ 600 мс.
 */

import type { ArtRarity } from "@/lib/chest-art";

export type CeremonyPhase = "idle" | "shake" | "glow" | "lid" | "fly" | "mascot" | "card";
export type CeremonyCue = "rise" | "open" | "reward" | "land";

export type TimelineBeat = {
  phase: CeremonyPhase;
  at: number;
  duration: number;
  cues: CeremonyCue[];
};

export function buildTimeline(input: { rarity: ArtRarity; reduced: boolean }): TimelineBeat[] {
  if (input.reduced) {
    return [
      { phase: "idle", at: 0, duration: 150, cues: [] },
      { phase: "lid", at: 150, duration: 330, cues: [] },
      { phase: "card", at: 480, duration: 120, cues: ["reward"] },
    ];
  }
  // Редкость не двигает тайминг: цвет приходит из артов, не из часов.
  void input.rarity;
  return [
    { phase: "shake", at: 0, duration: 900, cues: ["rise"] },
    { phase: "glow", at: 500, duration: 1000, cues: [] },
    { phase: "lid", at: 1500, duration: 500, cues: ["open"] },
    { phase: "fly", at: 1700, duration: 900, cues: ["reward"] },
    { phase: "mascot", at: 2000, duration: 1000, cues: [] },
    { phase: "card", at: 2500, duration: 800, cues: ["land"] },
  ];
}

export function timelineEnd(beats: TimelineBeat[]): number {
  return beats.reduce((max, beat) => Math.max(max, beat.at + beat.duration), 0);
}
