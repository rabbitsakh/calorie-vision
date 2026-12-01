"use client";

import { MascotRenderer } from "@/components/MascotRenderer";
import { mascotMotionClass, type MascotBaseProps, type MascotPose } from "@/lib/mascot-types";
import { type MascotGesture } from "@/lib/mascot-liveness";
import { type MascotLookId, type MascotSkinId } from "@/lib/mascot-skin";

export { mascotMotionClass, type MascotPose, type MascotGesture, type MascotSkinId };

export type MascotProps = Omit<MascotBaseProps, "skin"> & {
  /** Календарный скин или наряд. Без пропа — провайдер, затем авто по дате. */
  skin?: MascotLookId;
};

/**
 * Default mascot entry — routes through MascotRenderer (art / optional rive).
 */
export function Mascot({ skin, ...props }: MascotProps) {
  return <MascotRenderer skin={skin} {...props} />;
}
