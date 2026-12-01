/**
 * Кнопки уведомления. iOS PWA часто игнорирует actions — тогда остаётся обычный тап.
 */

import type { ReminderKind } from "@/lib/push-reminder-schedule";
import { CLOSE_DAY_KIND, type CloseDayKind } from "@/lib/push-budget";

export type ReminderAction = { action: string; title: string };

export type ReminderActionKind = ReminderKind | CloseDayKind;

const WATER_KINDS = new Set<string>(["water_midday", "water_evening"]);
const MEAL_KINDS = new Set<string>(["breakfast", "lunch", "dinner", "unlogged_dinner"]);

export function reminderWaterMl(presetMl: number | null | undefined): number {
  if (presetMl != null && Number.isFinite(presetMl) && presetMl >= 50 && presetMl <= 2000) {
    return Math.round(presetMl);
  }
  return 250;
}

export function reminderActions(input: {
  kind: ReminderActionKind;
  /** Вид, чей текст взяли для «Закрыть день». */
  sourceKind?: ReminderKind | null;
  waterPresetMl?: number | null;
  yesterdayHasMeal?: boolean;
}): ReminderAction[] {
  const kind = input.kind === CLOSE_DAY_KIND ? input.sourceKind ?? "" : input.kind;
  if (WATER_KINDS.has(kind)) {
    return [{ action: "add_water", title: `+${reminderWaterMl(input.waterPresetMl)} мл` }];
  }
  if (MEAL_KINDS.has(kind)) {
    const actions: ReminderAction[] = [];
    if (input.yesterdayHasMeal) actions.push({ action: "like_yesterday", title: "Как вчера" });
    actions.push({ action: "log", title: "Записать" });
    return actions;
  }
  return [];
}

/** Ключ идемпотентности воды из пуша: повтор кнопки не наливает второй стакан. */
export function pushWaterRequestId(date: string, ml: number): string {
  const raw = `push-water-${date}-${ml}`.replace(/[^A-Za-z0-9_-]/g, "");
  return raw.slice(0, 64);
}

export function pushMealActionType(actions: readonly ReminderAction[]): string | null {
  if (actions.some((action) => action.action === "add_water")) return "cv-water";
  if (actions.some((action) => action.action === "like_yesterday")) return "cv-meal-yesterday";
  if (actions.some((action) => action.action === "log")) return "cv-meal-log";
  return null;
}
