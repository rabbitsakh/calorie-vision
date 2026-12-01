"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { MascotLookId, MascotRendererMode } from "@/lib/mascot-skin";

type MascotSkinContextValue = {
  /** null — авто по дате. "default" — обычный маскот без сезона. Иначе наряд или явный скин. */
  skinOverride: MascotLookId | null;
  rendererOverride: MascotRendererMode | null;
};

const MascotSkinContext = createContext<MascotSkinContextValue>({
  skinOverride: null,
  rendererOverride: null,
});

export function MascotSkinProvider({
  skinOverride = null,
  rendererOverride = null,
  children,
}: {
  skinOverride?: MascotLookId | null;
  rendererOverride?: MascotRendererMode | null;
  children: ReactNode;
}) {
  return (
    <MascotSkinContext.Provider value={{ skinOverride, rendererOverride }}>
      {children}
    </MascotSkinContext.Provider>
  );
}

export function useMascotSkinOverrides() {
  return useContext(MascotSkinContext);
}
