"use client";

import { useEffect, useState } from "react";
import { FullscreenCelebration } from "@/components/FullscreenCelebration";
import { SoftCelebration } from "@/components/SoftCelebration";
import { celebrationMode, type DayGoalScene } from "@/lib/celebration-priority";
import { getFullscreenCelebrationCount } from "@/lib/celebration-daily-cap";
import { subscribeDayGoals } from "@/lib/day-goal-bus";

/** Одна сцена целей дня: список, если их несколько в коротком окне. */
export function DayGoalsScene({ today }: { today: string }) {
  const [scene, setScene] = useState<DayGoalScene | null>(null);

  useEffect(() => subscribeDayGoals(setScene), []);

  if (!scene) return null;
  const close = () => setScene(null);
  const lines = scene.items;
  if (scene.merged && celebrationMode("day-goals", getFullscreenCelebrationCount()) === "fullscreen") {
    return (
      <FullscreenCelebration
        open
        title={scene.title}
        subtitle={lines.join(" · ")}
        lines={lines}
        variant="goal"
        pose="goal"
        onClose={close}
      />
    );
  }
  return (
    <SoftCelebration
      muteDate={today}
      open
      title={scene.title}
      subtitle={scene.merged ? undefined : lines[0]}
      lines={scene.merged ? lines : undefined}
      pose="goal"
      variant="goal"
      onClose={close}
    />
  );
}
