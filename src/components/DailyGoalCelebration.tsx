"use client";

import { useEffect, useRef } from "react";
import { useOptionalRationDay } from "@/components/RationDayProvider";
import { queueDayGoal } from "@/lib/day-goal-bus";
import {
  dailyGoalCelebrationCopy,
  isCalorieGoalCorridor,
  isDangerousCalorieUndereat,
  isWeightGoal,
  type WeightGoal,
} from "@/lib/diet";
import { withBasePath } from "@/lib/paths";
import {
  isSoftCelebrationQuietBlocked,
  isSoftCelebrationSeen,
  isSoftCelebrationsMutedToday,
  markSoftCelebrationSeen,
} from "@/lib/soft-celebration";

type DailyGoalCelebrationProps = {
  today: string;
  selectedDate: string;
  refreshKey: number;
};

type MealsDayPayload = {
  totalCalories?: number;
  goal?: WeightGoal | null;
  target?: { calories: number } | null;
};

/**
 * Fires once when daily calories first enter the ±8% goal corridor.
 * Never celebrates dangerous LOSE undereating (<75% of target).
 */
export function DailyGoalCelebration({
  today,
  selectedDate,
  refreshKey,
}: DailyGoalCelebrationProps) {
  const day = useOptionalRationDay();
  const prevInCorridor = useRef<boolean | null>(null);

  useEffect(() => {
    if (selectedDate !== today) return;

    function apply(data: MealsDayPayload) {
      const actual = data.totalCalories ?? 0;
      const target = data.target?.calories ?? 0;
      const goal = isWeightGoal(data.goal) ? data.goal : null;

      if (!target || !goal) {
        prevInCorridor.current = false;
        return;
      }

      if (isDangerousCalorieUndereat(actual, target, goal)) {
        prevInCorridor.current = false;
        return;
      }

      const inCorridor = isCalorieGoalCorridor(actual, target);

      if (
        prevInCorridor.current === false &&
        inCorridor &&
        !isSoftCelebrationsMutedToday(today) &&
        !isSoftCelebrationSeen("daily-goal", today)
      ) {
        if (isSoftCelebrationQuietBlocked()) {
          return;
        }
        markSoftCelebrationSeen("daily-goal", today);
        const copy = dailyGoalCelebrationCopy(goal, actual, target);
        queueDayGoal({ kind: "calories", title: copy.title, at: Date.now() });
      }

      prevInCorridor.current = inCorridor;
    }

    if (day?.data?.meals && day.data.date === today) {
      apply(day.data.meals);
      return;
    }

    if (day && day.date === today && day.loading) {
      return;
    }

    void (async () => {
      try {
        const resp = await fetch(
          withBasePath(`/api/meals?date=${encodeURIComponent(today)}`),
        );
        if (!resp.ok) return;
        apply((await resp.json()) as MealsDayPayload);
      } catch {
        // non-critical
      }
    })();
  }, [today, selectedDate, refreshKey, day]);

  return null;
}
