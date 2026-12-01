"use client";

import { useCallback, useEffect, useState } from "react";
import { withBasePath } from "@/lib/paths";
import {
  WATER_PRESETS_STORAGE_KEY,
  promoteLastUsedPreset,
  validateWaterPresets,
  waterButtonAmounts,
  type WaterPresetResult,
} from "@/lib/water-presets";

function readCache(): number[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(WATER_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = validateWaterPresets(JSON.parse(raw) as unknown);
    return parsed.ok ? parsed.presets : [];
  } catch {
    return [];
  }
}

function writeCache(presets: number[]): void {
  try {
    localStorage.setItem(WATER_PRESETS_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // private mode
  }
}

export function useWaterPresets() {
  const [custom, setCustom] = useState<number[]>([]);

  useEffect(() => {
    setCustom(readCache());
    let cancelled = false;
    void (async () => {
      try {
        const resp = await fetch(withBasePath("/api/ui-prefs"), { cache: "no-store" });
        if (!resp.ok || cancelled) return;
        const data = (await resp.json()) as { waterPresetsMl?: number[] | null };
        const parsed = validateWaterPresets(data.waterPresetsMl ?? []);
        if (!parsed.ok || cancelled) return;
        setCustom(parsed.presets);
        writeCache(parsed.presets);
      } catch {
        // офлайн — остаётся кэш
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const savePresets = useCallback(async (presets: number[]): Promise<WaterPresetResult> => {
    const parsed = validateWaterPresets(presets);
    if (!parsed.ok) return parsed;
    setCustom(parsed.presets);
    writeCache(parsed.presets);
    try {
      await fetch(withBasePath("/api/ui-prefs"), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ waterPresetsMl: parsed.presets }),
      });
    } catch {
      // кэш уже записан, сервер догонит при следующей удачной связи
    }
    return parsed;
  }, []);

  const rememberUsed = useCallback(
    (ml: number) => {
      setCustom((current) => {
        if (current.length === 0) return current;
        const next = promoteLastUsedPreset(current, ml);
        if (next.join(",") === current.join(",")) return current;
        writeCache(next);
        void fetch(withBasePath("/api/ui-prefs"), {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ waterPresetsMl: next }),
        }).catch(() => undefined);
        return next;
      });
    },
    [],
  );

  return {
    amounts: waterButtonAmounts(custom),
    custom,
    savePresets,
    rememberUsed,
  };
}
