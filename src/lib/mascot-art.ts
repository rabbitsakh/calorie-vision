/**
 * Soft-3D illustrated mascot art (pose stills under /public/mascot/art).
 */

import type { GrowthStage } from "@/lib/mascot-growth";
import type { MascotPose } from "@/lib/mascot-types";
import type { MascotGesture } from "@/lib/mascot-liveness";
import {
  MASCOT_ART_FULL_POSES,
  MASCOT_OUTFIT_POSES,
  isIllustratedOutfitId,
  isMascotOutfitId,
  type MascotLookId,
  type MascotRendererMode,
  type MascotSkinId,
} from "@/lib/mascot-skin";

export const MASCOT_ART_POSES = [
  "idle",
  "cheer",
  "streak",
  "goal",
  "empty",
  "tip",
] as const satisfies readonly MascotPose[];

export type MascotArtPoseId = (typeof MASCOT_ART_POSES)[number] | "pet";

const FULL = MASCOT_ART_FULL_POSES;

/** Seasonal stills that ship under /mascot/art/{skin}/{pose}.webp */
export const MASCOT_ART_SEASONAL: Record<
  Exclude<MascotSkinId, "default">,
  readonly MascotArtPoseId[]
> = {
  winter: FULL,
  spring: FULL,
  summer: FULL,
  autumn: FULL,
  newyear: FULL,
  halloween: FULL,
  feb23: FULL,
  march8: FULL,
  valentine: FULL,
  cosmonaut: FULL,
  victory: FULL,
  knowledge: FULL,
};

/** Gesture → art still (pet has a dedicated frame; others keep the current pose). */
const GESTURE_ART: Partial<Record<MascotGesture, MascotArtPoseId>> = {
  pet: "pet",
  react: "cheer",
  wave: "cheer",
};

/** Resolve which art still to show for pose + optional one-shot gesture. */
export function resolveMascotArtPose(
  pose: MascotPose = "idle",
  gesture: MascotGesture = "none",
): MascotArtPoseId {
  if (gesture !== "none") {
    const mapped = GESTURE_ART[gesture];
    if (mapped) return mapped;
  }
  return pose;
}

function skinHasArt(skin: MascotSkinId, pose: MascotArtPoseId): boolean {
  if (skin === "default") return false;
  return (MASCOT_ART_SEASONAL[skin] as readonly MascotArtPoseId[]).includes(pose);
}

function stageFolder(stage: Exclude<GrowthStage, "sprout">): string {
  return stage === "bush" ? "stage-bush" : "stage-tree";
}

/**
 * Росток: /mascot/art/{pose}.webp, сезон — своя папка, наряд — свои кадры.
 * Куст и дерево без наряда: /mascot/art/stage-bush|stage-tree/{pose}.webp.
 * Наряд на кусте и дереве: idle этой стадии, поза не снимает одежду.
 */
export function mascotArtUrl(
  pose: MascotArtPoseId,
  skin: MascotLookId = "default",
  stage: GrowthStage = "sprout",
): string {
  if (stage === "bush" || stage === "tree") {
    const folder = stageFolder(stage);
    if (isIllustratedOutfitId(skin)) {
      return `/mascot/art/${skin}/${folder}/idle.webp`;
    }
    const still = (MASCOT_ART_FULL_POSES as readonly string[]).includes(pose) ? pose : "idle";
    return `/mascot/art/${folder}/${still}.webp`;
  }
  if (isMascotOutfitId(skin)) {
    const poses = MASCOT_OUTFIT_POSES[skin] as readonly string[];
    if (poses.includes(pose)) return `/mascot/art/${skin}/${pose}.webp`;
    return `/mascot/art/${skin}/idle.webp`;
  }
  if (isIllustratedOutfitId(skin)) {
    return `/mascot/art/${skin}/idle.webp`;
  }
  if (skinHasArt(skin, pose)) {
    return `/mascot/art/${skin}/${pose}.webp`;
  }
  return `/mascot/art/${pose}.webp`;
}

/** Art wins in auto for all sizes (SVG path removed). */
export function shouldUseMascotArt(opts: {
  mode?: MascotRendererMode;
  size: "sm" | "md" | "lg" | "xl";
  reducedMotion: boolean;
}): boolean {
  const mode = opts.mode ?? "auto";
  if (mode === "rive") return false;
  if (mode === "art") return true;
  return true;
}
