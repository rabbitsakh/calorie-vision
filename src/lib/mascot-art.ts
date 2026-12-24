/**
 * Soft-3D illustrated mascot art (pose stills under /public/mascot/art).
 */

import type { GrowthStage } from "@/lib/mascot-growth";
import type { MascotPose } from "@/lib/mascot-types";
import type { MascotGesture } from "@/lib/mascot-liveness";
import {
  MASCOT_ART_FULL_POSES,
  isIllustratedOutfitId,
  resolveMascotSkin,
  type MascotLookId,
  type MascotRendererMode,
  type MascotSkinId,
} from "@/lib/mascot-skin";

/** Ломает кэш арта. Поднимать, когда кадры в /mascot/art меняются. */
export const MASCOT_ART_VERSION = "stage4";

/**
 * Сезоны и датовые паки без кадров стадий fit1..fit4.
 * Пустой список: у зимы, весны, лета, осени, 14 февраля, космоса, 9 мая и 1 сентября
 * есть кадры stage-fit, автоскин по дате снова включён.
 */
export const SKINS_WITHOUT_FIT_FRAMES = [] as const satisfies readonly MascotSkinId[];

const LEGACY_FLAT_SKINS = new Set<MascotSkinId>(SKINS_WITHOUT_FIT_FRAMES);

/** Сезонные и датовые скины с кадрами стадий. Праздничные вещи гардероба сюда не входят. */
export const SEASONAL_FIT_SKIN_IDS = [
  "winter",
  "spring",
  "summer",
  "autumn",
  "valentine",
  "cosmonaut",
  "victory",
  "knowledge",
] as const satisfies readonly MascotSkinId[];

const SEASONAL_FIT_SKINS = new Set<MascotSkinId>(SEASONAL_FIT_SKIN_IDS);

export function isLegacyFlatSkin(skin: string | null | undefined): boolean {
  return Boolean(skin && LEGACY_FLAT_SKINS.has(skin as MascotSkinId));
}

export function isSeasonalFitSkin(skin: string | null | undefined): boolean {
  return Boolean(skin && SEASONAL_FIT_SKINS.has(skin as MascotSkinId));
}

/** Авто-скин для экрана. Сезон и датовый пак с fit-кадрами надеваются по дате. */
export function displayedAutoSkin(date = new Date()): MascotSkinId {
  const skin = resolveMascotSkin(date);
  return isLegacyFlatSkin(skin) ? "default" : skin;
}

function versionedArt(path: string): string {
  return path.includes("?") ? path : `${path}?v=${MASCOT_ART_VERSION}`;
}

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

/** Позы, которые лежат в /mascot/art/stage-fit{N}. */
export const GROWTH_BODY_POSES: Record<GrowthStage, readonly MascotArtPoseId[]> = {
  fit1: FULL,
  fit2: FULL,
  fit3: FULL,
  fit4: FULL,
};

/**
 * Кадр тела стадии. Нет позы — idle той же стадии, затем базовый /mascot/art/{pose}.webp.
 */
export function growthStageArtUrl(
  stage: GrowthStage,
  pose: MascotArtPoseId,
  available: readonly string[] = GROWTH_BODY_POSES[stage],
): string {
  if (available.includes(pose)) return `/mascot/art/stage-${stage}/${pose}.webp`;
  if (available.includes("idle")) return `/mascot/art/stage-${stage}/idle.webp`;
  return `/mascot/art/${pose}.webp`;
}

/**
 * Кадр наряда на текущей стадии.
 * Нет позы — idle той же стадии, затем /mascot/art/<id>/idle.webp, затем тело стадии.
 */
export function outfitStageArtUrl(
  id: string,
  stage: GrowthStage,
  pose: MascotArtPoseId,
  available: readonly string[] = MASCOT_ART_FULL_POSES,
  legacyIdle = true,
): string {
  if (available.includes(pose)) return `/mascot/art/${id}/stage-${stage}/${pose}.webp`;
  if (available.includes("idle")) return `/mascot/art/${id}/stage-${stage}/idle.webp`;
  if (legacyIdle) return `/mascot/art/${id}/idle.webp`;
  return growthStageArtUrl(stage, pose);
}

/**
 * Базовый маскот без наряда: /mascot/art/stage-fit{N}/{pose}.webp.
 * Наряд (обычный, секретный, праздничный) и сезонный скин берут кадр своей стадии.
 * Скин из SKINS_WITHOUT_FIT_FRAMES не подставляет старый плоский арт: та же стадия фигуры.
 */
export function mascotArtUrl(
  pose: MascotArtPoseId,
  skin: MascotLookId = "default",
  stage: GrowthStage = "fit1",
): string {
  let path: string;
  if (isIllustratedOutfitId(skin) || (isSeasonalFitSkin(skin) && !isLegacyFlatSkin(skin))) {
    path = outfitStageArtUrl(skin, stage, pose);
  } else if (skin === "default" || isLegacyFlatSkin(skin) || !skinHasArt(skin, pose)) {
    path = growthStageArtUrl(stage, pose);
  } else {
    path = `/mascot/art/${skin}/${pose}.webp`;
  }
  return versionedArt(path);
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
