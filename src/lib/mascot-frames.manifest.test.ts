import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import type { GrowthStage } from "./mascot-growth.ts";
import {
  GROWTH_BODY_POSES,
  MASCOT_ART_VERSION,
  SEASONAL_FIT_SKIN_IDS,
  SKINS_WITHOUT_FIT_FRAMES,
  displayedAutoSkin,
  isLegacyFlatSkin,
  mascotArtUrl,
  type MascotArtPoseId,
} from "./mascot-art.ts";
import { HOLIDAY_DEFS, OUTFIT_DEFS } from "./mascot-outfits.ts";
import { SECRET_DEFS } from "./mascot-secrets.ts";
import {
  MASCOT_ART_FULL_POSES,
  MASCOT_SKIN_IDS,
  isIllustratedOutfitId,
  resolveMascotSkin,
  type MascotLookId,
  type MascotSkinId,
} from "./mascot-skin.ts";

const ART_ROOT = join(process.cwd(), "public/mascot/art");
const MANIFEST_PATH = join(process.cwd(), "src/data/mascot-frames.manifest.json");

/** Скины без кадров стадий. Пусто: сезоны и датовые паки снова с fit-артом. */
const WITHOUT_FIT_FRAMES = [] as const satisfies readonly MascotSkinId[];

/** Сезоны и датовые паки с кадрами стадий, автоскин включён. */
const SEASONAL_FIT_FRAMES = [
  "winter",
  "spring",
  "summer",
  "autumn",
  "valentine",
  "cosmonaut",
  "victory",
  "knowledge",
] as const satisfies readonly MascotSkinId[];

const SEASONAL_FIT_DATES: Record<(typeof SEASONAL_FIT_FRAMES)[number], Date> = {
  winter: new Date(2026, 11, 24),
  spring: new Date(2026, 2, 20),
  summer: new Date(2026, 6, 15),
  autumn: new Date(2026, 9, 15),
  valentine: new Date(2026, 1, 14),
  cosmonaut: new Date(2026, 3, 12),
  victory: new Date(2026, 4, 9),
  knowledge: new Date(2026, 8, 1),
};

type StagePoses = Record<string, string[]>;

type FramesManifest = {
  base: StagePoses;
  outfits: Record<string, StagePoses>;
  withoutFitFrames: string[];
};

function loadManifest(): FramesManifest {
  const raw = JSON.parse(readFileSync(MANIFEST_PATH, "utf8")) as unknown;
  assert.equal(typeof raw, "object");
  assert.ok(raw);
  const row = raw as FramesManifest;
  assert.equal(typeof row.base, "object");
  assert.ok(row.base);
  assert.equal(typeof row.outfits, "object");
  assert.ok(row.outfits);
  assert.ok(Array.isArray(row.withoutFitFrames));
  return row;
}

function wardrobeOutfitIds(): MascotLookId[] {
  const ids = [
    ...OUTFIT_DEFS.map((def) => def.id),
    ...SECRET_DEFS.map((def) => def.id),
    ...HOLIDAY_DEFS.map((def) => def.id),
  ];
  assert.equal(new Set(ids).size, ids.length, "id нарядов пересекаются");
  return ids;
}

function stages(): GrowthStage[] {
  return Object.keys(GROWTH_BODY_POSES) as GrowthStage[];
}

/** Путь, который mascot-art.ts реально подставляет в src кадра. */
function requestedFrame(look: MascotLookId, stage: GrowthStage, pose: MascotArtPoseId): string {
  const url = mascotArtUrl(pose, look, stage);
  const [path, query] = url.split("?");
  assert.equal(query, `v=${MASCOT_ART_VERSION}`, url);
  const prefix = "/mascot/art/";
  assert.equal(path.startsWith(prefix), true, url);
  return path.slice(prefix.length);
}

function manifestHas(manifest: FramesManifest, rel: string): boolean {
  const parts = rel.split("/");
  if (parts.length === 2) {
    const [stageDir, file] = parts;
    const stage = stageDir.slice("stage-".length);
    const pose = file.slice(0, -".webp".length);
    return manifest.base[stage]?.includes(pose) ?? false;
  }
  if (parts.length === 3) {
    const [id, stageDir, file] = parts;
    const stage = stageDir.slice("stage-".length);
    const pose = file.slice(0, -".webp".length);
    return manifest.outfits[id]?.[stage]?.includes(pose) ?? false;
  }
  return false;
}

function requiredFrames(): string[] {
  const frames: string[] = [];
  for (const stage of stages()) {
    for (const pose of GROWTH_BODY_POSES[stage]) {
      const rel = requestedFrame("default", stage, pose);
      assert.equal(rel, `stage-${stage}/${pose}.webp`);
      frames.push(rel);
    }
  }
  for (const id of wardrobeOutfitIds()) {
    assert.equal(isIllustratedOutfitId(id), true, id);
    for (const stage of stages()) {
      for (const pose of MASCOT_ART_FULL_POSES) {
        const rel = requestedFrame(id, stage, pose);
        assert.equal(rel, `${id}/stage-${stage}/${pose}.webp`);
        frames.push(rel);
      }
    }
  }
  for (const id of SEASONAL_FIT_FRAMES) {
    assert.equal(isIllustratedOutfitId(id), false, id);
    for (const stage of stages()) {
      for (const pose of MASCOT_ART_FULL_POSES) {
        const rel = requestedFrame(id, stage, pose);
        assert.equal(rel, `${id}/stage-${stage}/${pose}.webp`);
        frames.push(rel);
      }
    }
  }
  return frames;
}

function manifestFrames(manifest: FramesManifest): string[] {
  const frames: string[] = [];
  for (const [stage, poses] of Object.entries(manifest.base)) {
    for (const pose of poses) frames.push(`stage-${stage}/${pose}.webp`);
  }
  for (const [id, group] of Object.entries(manifest.outfits)) {
    for (const [stage, poses] of Object.entries(group)) {
      for (const pose of poses) frames.push(`${id}/stage-${stage}/${pose}.webp`);
    }
  }
  return frames;
}

/** В репозитории есть хотя бы один webp стадии. Иначе сверяем только код и манифест. */
function repoHasFitFrames(root: string): boolean {
  if (!existsSync(root)) return false;
  let entries;
  try {
    entries = readdirSync(root, { withFileTypes: true });
  } catch {
    return false;
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dirs = entry.name.startsWith("stage-fit")
      ? [join(root, entry.name)]
      : stages().map((stage) => join(root, entry.name, `stage-${stage}`));
    for (const dir of dirs) {
      if (!existsSync(dir)) continue;
      try {
        if (readdirSync(dir).some((name) => name.endsWith(".webp"))) return true;
      } catch {
        // каталог недоступен
      }
    }
  }
  return false;
}

describe("манифест кадров маскота", () => {
  test("каждый наряд гардероба и базовая фигура есть в манифесте со всеми запрошенными кадрами", () => {
    const manifest = loadManifest();
    const missing: string[] = [];
    for (const rel of requiredFrames()) {
      if (!manifestHas(manifest, rel)) missing.push(rel);
    }
    assert.deepEqual(missing, []);
  });

  test("если кадры лежат в репозитории, каждый файл из манифеста и из запроса существует", (t) => {
    if (!repoHasFitFrames(ART_ROOT)) {
      t.skip("в репозитории нет webp стадий — тест сверяет код с манифестом");
      return;
    }
    const manifest = loadManifest();
    const missing: string[] = [];
    const expected = new Set([...requiredFrames(), ...manifestFrames(manifest)]);
    for (const rel of expected) {
      if (!existsSync(join(ART_ROOT, rel))) missing.push(rel);
    }
    assert.deepEqual(missing, []);
  });

  test("скины без fit-кадров не надеваются сами: автоскин выключен", () => {
    const manifest = loadManifest();
    assert.deepEqual([...SKINS_WITHOUT_FIT_FRAMES], [...WITHOUT_FIT_FRAMES]);
    assert.deepEqual(manifest.withoutFitFrames, [...WITHOUT_FIT_FRAMES]);

    const previous = process.env.NEXT_PUBLIC_MASCOT_SKIN;
    delete process.env.NEXT_PUBLIC_MASCOT_SKIN;
    try {
      for (const id of WITHOUT_FIT_FRAMES) {
        assert.equal(isLegacyFlatSkin(id), true, id);
        assert.equal(isIllustratedOutfitId(id), false, id);
        assert.equal(manifest.outfits[id], undefined, id);
        assert.equal(mascotArtUrl("idle", id, "fit2"), mascotArtUrl("idle", "default", "fit2"));
        assert.equal(mascotArtUrl("cheer", id, "fit4").includes(`/${id}/`), false);
      }
    } finally {
      if (previous === undefined) delete process.env.NEXT_PUBLIC_MASCOT_SKIN;
      else process.env.NEXT_PUBLIC_MASCOT_SKIN = previous;
    }
  });

  test("сезонные скины с fit-кадрами надеваются сами: 24.12 выбирается winter", () => {
    const manifest = loadManifest();
    assert.deepEqual([...SEASONAL_FIT_SKIN_IDS], [...SEASONAL_FIT_FRAMES]);
    assert.deepEqual(manifest.withoutFitFrames, []);

    const previous = process.env.NEXT_PUBLIC_MASCOT_SKIN;
    delete process.env.NEXT_PUBLIC_MASCOT_SKIN;
    try {
      assert.equal(displayedAutoSkin(new Date(2026, 11, 24)), "winter");
      for (const id of SEASONAL_FIT_FRAMES) {
        assert.equal(isLegacyFlatSkin(id), false, id);
        assert.equal(isIllustratedOutfitId(id), false, id);
        assert.ok(manifest.outfits[id], id);
        const date = SEASONAL_FIT_DATES[id];
        assert.equal(resolveMascotSkin(date), id, id);
        assert.equal(displayedAutoSkin(date), id, id);
        assert.equal(mascotArtUrl("idle", id, "fit2"), `/mascot/art/${id}/stage-fit2/idle.webp?v=${MASCOT_ART_VERSION}`);
        assert.equal(mascotArtUrl("cheer", id, "fit4").includes(`/${id}/stage-fit4/`), true);
      }
    } finally {
      if (previous === undefined) delete process.env.NEXT_PUBLIC_MASCOT_SKIN;
      else process.env.NEXT_PUBLIC_MASCOT_SKIN = previous;
    }

    for (const id of MASCOT_SKIN_IDS) {
      if (id === "default") continue;
      if ((WITHOUT_FIT_FRAMES as readonly string[]).includes(id)) continue;
      if ((SEASONAL_FIT_FRAMES as readonly string[]).includes(id)) {
        assert.ok(manifest.outfits[id], id);
        continue;
      }
      assert.equal(isIllustratedOutfitId(id), true, `${id} нет ни в списке без кадров, ни в нарядах`);
      assert.ok(manifest.outfits[id], id);
    }
  });
});
