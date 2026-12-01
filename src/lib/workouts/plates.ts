/**
 * Раскладка блинов на одну сторону штанги.
 * Гриф 20 кг, блины 25 / 20 / 15 / 10 / 5 / 2,5 / 1,25.
 */

import { catalogById, EXERCISE_CATALOG } from "@/lib/workouts/exercise-catalog";
import { normalizeExerciseName } from "@/lib/workouts/exercise-name";

export const DEFAULT_BAR_KG = 20;
export const PLATE_KG = [25, 20, 15, 10, 5, 2.5, 1.25] as const;

const PLATE_G = PLATE_KG.map((kg) => Math.round(kg * 1000));

export type PlateLayout = {
  achievable: boolean;
  loadedKg: number;
  targetKg: number;
  barKg: number;
  perSide: number[];
  note: string | null;
};

function formatKg(value: number): string {
  return String(Math.round(value * 1000) / 1000).replace(".", ",");
}

export function layoutPlates(totalKg: number, barKg = DEFAULT_BAR_KG): PlateLayout {
  const bar = Number.isFinite(barKg) && barKg > 0 ? barKg : DEFAULT_BAR_KG;
  const targetG = Number.isFinite(totalKg) ? Math.round(totalKg * 1000) : 0;
  const barG = Math.round(bar * 1000);
  if (targetG <= 0) {
    return {
      achievable: false,
      loadedKg: bar,
      targetKg: 0,
      barKg: bar,
      perSide: [],
      note: null,
    };
  }
  if (targetG < barG) {
    return {
      achievable: false,
      loadedKg: bar,
      targetKg: targetG / 1000,
      barKg: bar,
      perSide: [],
      note: `Меньше грифа ${formatKg(bar)} кг не собрать`,
    };
  }
  let side = Math.floor((targetG - barG) / 2);
  const perSide: number[] = [];
  for (const plate of PLATE_G) {
    while (side >= plate) {
      perSide.push(plate / 1000);
      side -= plate;
    }
  }
  const used = perSide.reduce((sum, kg) => sum + Math.round(kg * 1000), 0);
  const loadedG = barG + used * 2;
  const achievable = loadedG === targetG;
  return {
    achievable,
    loadedKg: loadedG / 1000,
    targetKg: targetG / 1000,
    barKg: bar,
    perSide,
    note: achievable ? null : `Ближайший меньший: ${formatKg(loadedG / 1000)} кг`,
  };
}

export function formatPlateSide(layout: PlateLayout): string {
  const plates = layout.perSide.length > 0 ? layout.perSide.map(formatKg).join(" + ") : "без блинов";
  const line = `На сторону: ${plates}`;
  return layout.note ? `${line}. ${layout.note}` : line;
}

export function exerciseUsesBarbell(input: {
  catalogId?: string | null;
  name?: string | null;
}): boolean {
  const id = input.catalogId?.trim();
  if (id) {
    const row = catalogById(id);
    return row?.equipment === "barbell";
  }
  const name = normalizeExerciseName(input.name ?? "");
  if (!name) return false;
  return EXERCISE_CATALOG.some(
    (row) => row.equipment === "barbell" && (row.nameNorm === name || row.synonymNorms.includes(name)),
  );
}
