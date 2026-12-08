"use client";

import { createContext, useContext, type ReactNode } from "react";
import { GROWTH_STAGE_START, type GrowthStage } from "@/lib/mascot-growth";
import type { SceneChoice, SceneId } from "@/lib/mascot-scenes";
import type { MascotLookId, MascotRendererMode } from "@/lib/mascot-skin";

type MascotSkinContextValue = {
  /** null — авто по дате. "default" — обычный маскот без сезона. Иначе наряд или явный скин. */
  skinOverride: MascotLookId | null;
  rendererOverride: MascotRendererMode | null;
  growthStage: GrowthStage;
  growthCaption: string;
  sceneChoice: SceneChoice;
  unlockedScenes: readonly SceneId[];
};

const MascotSkinContext = createContext<MascotSkinContextValue>({
  skinOverride: null,
  rendererOverride: null,
  growthStage: GROWTH_STAGE_START,
  growthCaption: "",
  sceneChoice: "auto",
  unlockedScenes: [],
});

export function MascotSkinProvider({
  skinOverride = null,
  rendererOverride = null,
  growthStage = GROWTH_STAGE_START,
  growthCaption = "",
  sceneChoice = "auto",
  unlockedScenes = [],
  children,
}: {
  skinOverride?: MascotLookId | null;
  rendererOverride?: MascotRendererMode | null;
  growthStage?: GrowthStage;
  growthCaption?: string;
  sceneChoice?: SceneChoice;
  unlockedScenes?: readonly SceneId[];
  children: ReactNode;
}) {
  return (
    <MascotSkinContext.Provider
      value={{ skinOverride, rendererOverride, growthStage, growthCaption, sceneChoice, unlockedScenes }}
    >
      {children}
    </MascotSkinContext.Provider>
  );
}

export function useMascotSkinOverrides() {
  return useContext(MascotSkinContext);
}
