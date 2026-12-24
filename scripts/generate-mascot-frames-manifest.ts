/**
 * Собирает src/data/mascot-frames.manifest.json из папки кадров маскота.
 *
 * База:  <dir>/stage-fitN/<pose>.webp
 * Наряд: <dir>/<id>/stage-fitN/<pose>.webp
 *
 *   npm run mascot:frames
 *   npm run mascot:frames -- public/mascot/art
 *   npm run mascot:frames -- /путь/к/папке
 *
 * Новый наряд: положить все позы стадий fit1..fit4, которые запрашивает
 * mascot-art.ts, в public/mascot/art/<id>/ и запустить эту команду.
 * Манифест коммитится вместе с картинками. Тест не пустит в main наряд,
 * которого нет в манифесте или у которого не хватает кадра.
 *
 * Зима, весна, лето, осень, 14 февраля, космос, 9 мая и 1 сентября
 * пишутся в наряды, если у них есть кадры stage-fit. Скины из
 * SKINS_WITHOUT_FIT_FRAMES в outfits не попадают: автоскин для них выключен.
 */
import { readdirSync, writeFileSync } from "node:fs";
import { isAbsolute, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { SKINS_WITHOUT_FIT_FRAMES } from "../src/lib/mascot-art.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const stageOrder = ["fit1", "fit2", "fit3", "fit4"] as const;
const stageDirRe = /^stage-(fit[1-4])$/;
const poseRe = /^([a-z0-9]+)\.webp$/;

function framesDirFromArgv(): string {
  const arg = process.argv[2];
  if (!arg || arg.startsWith("-")) return join(root, "public/mascot/art");
  return isAbsolute(arg) ? arg : join(process.cwd(), arg);
}

function posesIn(dir: string): string[] {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  return names
    .map((name) => poseRe.exec(name)?.[1])
    .filter((pose): pose is string => Boolean(pose))
    .sort((a, b) => a.localeCompare(b));
}

function stagesIn(dir: string): Record<string, string[]> {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return {};
  }
  const found = new Map<string, string[]>();
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const match = stageDirRe.exec(entry.name);
    if (!match) continue;
    const poses = posesIn(join(dir, entry.name));
    if (poses.length === 0) continue;
    found.set(match[1], poses);
  }
  const stages: Record<string, string[]> = {};
  for (const stage of stageOrder) {
    const poses = found.get(stage);
    if (poses) stages[stage] = poses;
  }
  return stages;
}

const framesDir = framesDirFromArgv();
let top;
try {
  top = readdirSync(framesDir, { withFileTypes: true });
} catch {
  console.error(`Папка кадров не найдена: ${framesDir}`);
  process.exit(1);
}

const withoutFit = new Set<string>(SKINS_WITHOUT_FIT_FRAMES);
const base = stagesIn(framesDir);
const outfits: Record<string, Record<string, string[]>> = {};
for (const entry of top) {
  if (!entry.isDirectory() || entry.name.startsWith("stage-")) continue;
  if (withoutFit.has(entry.name)) continue;
  const stages = stagesIn(join(framesDir, entry.name));
  if (Object.keys(stages).length === 0) continue;
  outfits[entry.name] = stages;
}

const outfitCount = Object.keys(outfits).length;
const baseCount = Object.values(base).reduce((sum, poses) => sum + poses.length, 0);
if (baseCount === 0 && outfitCount === 0) {
  console.error(`В ${framesDir} нет кадров stage-fit. Манифест не перезаписан.`);
  process.exit(1);
}

const sortedOutfits = Object.fromEntries(
  Object.keys(outfits)
    .sort((a, b) => a.localeCompare(b))
    .map((id) => [id, outfits[id]]),
);

const manifest = {
  base,
  outfits: sortedOutfits,
  withoutFitFrames: [...SKINS_WITHOUT_FIT_FRAMES],
};

const outPath = join(root, "src/data/mascot-frames.manifest.json");
writeFileSync(outPath, `${JSON.stringify(manifest, null, 2)}\n`);

const outfitFrames = Object.values(sortedOutfits).reduce(
  (sum, stages) => sum + Object.values(stages).reduce((inner, poses) => inner + poses.length, 0),
  0,
);
console.info(
  `Манифест: база ${baseCount}, наряды ${outfitCount} (${outfitFrames} кадров), без fit-кадров ${manifest.withoutFitFrames.length}. ${outPath}`,
);
