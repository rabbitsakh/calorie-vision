export const DEFAULT_WATER_PRESETS_ML = [200, 250, 350, 500] as const;
export const WATER_PRESET_MIN_ML = 50;
export const WATER_PRESET_MAX_ML = 2000;
export const WATER_PRESET_LIMIT = 3;

export const WATER_PRESETS_STORAGE_KEY = "cv-water-presets-v1";

export type WaterPresetResult =
  | { ok: true; presets: number[] }
  | { ok: false; error: string };

/** Пустой список — снова кнопки по умолчанию. Иначе до трёх разных объёмов 50–2000 мл. */
export function validateWaterPresets(raw: unknown): WaterPresetResult {
  if (!Array.isArray(raw)) return { ok: false, error: "Нужен список объёмов" };
  if (raw.length > WATER_PRESET_LIMIT) return { ok: false, error: "Не больше трёх объёмов" };
  const presets: number[] = [];
  for (const item of raw) {
    const ml = typeof item === "number" ? item : typeof item === "string" ? Number(item) : NaN;
    if (!Number.isInteger(ml) || ml < WATER_PRESET_MIN_ML || ml > WATER_PRESET_MAX_ML) {
      return { ok: false, error: "Объём от 50 до 2000 мл" };
    }
    if (presets.includes(ml)) return { ok: false, error: "Объёмы не должны повторяться" };
    presets.push(ml);
  }
  return { ok: true, presets };
}

export function readWaterPresetsFromUiPrefs(json: unknown): number[] | null {
  if (!json || typeof json !== "object" || Array.isArray(json)) return null;
  const raw = (json as { waterPresetsMl?: unknown }).waterPresetsMl;
  if (raw == null) return null;
  const parsed = validateWaterPresets(raw);
  return parsed.ok ? parsed.presets : null;
}

/** Сохраняет остальные ключи JSON: следующие волны допишут тему и движение. */
export function mergeWaterPresetsIntoUiPrefs(json: unknown, presets: number[]): Record<string, unknown> {
  const base =
    json && typeof json === "object" && !Array.isArray(json)
      ? { ...(json as Record<string, unknown>) }
      : {};
  if (presets.length === 0) {
    delete base.waterPresetsMl;
    return base;
  }
  return { ...base, waterPresetsMl: presets };
}

/** Без своих объёмов — прежние четыре кнопки. */
export function waterButtonAmounts(presets: number[] | null | undefined): number[] {
  if (!presets || presets.length === 0) return [...DEFAULT_WATER_PRESETS_ML];
  return presets.slice(0, WATER_PRESET_LIMIT);
}

/** Последний использованный объём становится первым. Чужой объём список не меняет. */
export function promoteLastUsedPreset(presets: number[], usedMl: number): number[] {
  const index = presets.indexOf(usedMl);
  if (index <= 0) return presets;
  return [usedMl, ...presets.slice(0, index), ...presets.slice(index + 1)];
}
