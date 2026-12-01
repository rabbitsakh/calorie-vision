/**
 * Пороги контраста стиля «Сочный». Значения читаются из globals.css,
 * чтобы таблица не разъехалась с токенами.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { compositeOver, contrastRatio } from "./contrast.ts";

const cssPath = join(dirname(fileURLToPath(import.meta.url)), "../app/globals.css");

function extractBlock(css: string, marker: string): string {
  const start = css.indexOf(marker);
  assert.ok(start >= 0, `нет блока ${marker}`);
  const brace = css.indexOf("{", start);
  let depth = 0;
  for (let i = brace; i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    else if (css[i] === "}") {
      depth -= 1;
      if (depth === 0) return css.slice(brace + 1, i);
    }
  }
  throw new Error(`не закрыт ${marker}`);
}

function decls(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of block.replace(/\/\*[\s\S]*?\*\//g, "").split(";")) {
    const idx = part.indexOf(":");
    if (idx < 0) continue;
    const name = part.slice(0, idx).trim();
    if (!name.startsWith("--")) continue;
    out[name] = part.slice(idx + 1).trim().replace(/\s+/g, " ");
  }
  return out;
}

type Theme = "light" | "dark";

type Pair = {
  name: string;
  fg: string;
  bg: string;
  min: number;
  max?: number;
};

function token(theme: Record<string, string>, name: string): string {
  const value = theme[name];
  assert.ok(value, `нет токена ${name}`);
  return value;
}

function pairs(theme: Record<string, string>, mode: Theme): Pair[] {
  const text = (name: string, fg: string, bg: string): Pair => ({
    name,
    fg: token(theme, fg),
    bg: token(theme, bg),
    min: 4.5,
  });
  const graphic = (name: string, fg: string, bg: string, min = 3): Pair => ({
    name,
    fg: token(theme, fg),
    bg: token(theme, bg),
    min,
  });
  const list: Pair[] = [
    text("foreground/background", "--foreground", "--background"),
    text("foreground/card", "--foreground", "--card"),
    text("muted/background", "--muted", "--background"),
    text("muted/card", "--muted", "--card"),
    text("muted/surface-warm", "--muted", "--surface-warm"),
    text("muted/surface-mist", "--muted", "--surface-mist"),
    text("accent/background", "--accent", "--background"),
    text("accent/card", "--accent", "--card"),
    text("accent-ink/accent-soft", "--accent-ink", "--accent-soft"),
    text("on-accent/accent-fill", "--on-accent", "--accent-fill"),
  ];
  for (const name of ["accent-protein", "accent-fat", "accent-carbs", "accent-water", "accent-streak", "warn"]) {
    list.push(text(`${name}/background`, `--${name}`, "--background"));
    list.push(text(`${name}/card`, `--${name}`, "--card"));
  }
  for (const surface of ["--background", "--card", "--surface-warm", "--surface-mist", "--accent-streak-soft"]) {
    list.push(text(`link/${surface}`, "--link", surface));
    list.push(text(`quiet/${surface}`, "--quiet", surface));
    list.push(text(`btn-line-ink/${surface}`, "--btn-line-ink", surface));
  }
  list.push(
    text("accent-streak/accent-streak-soft", "--accent-streak", "--accent-streak-soft"),
    text("warn-ink/warn-soft", "--warn-ink", "--warn-soft"),
    text("danger/card", "--danger", "--card"),
    text("chip-warm-ink/chip-warm", "--chip-warm-ink", "--chip-warm"),
    text("on-hero/hero-from", "--on-hero", "--hero-from"),
    text("on-hero/hero-via", "--on-hero", "--hero-via"),
    {
      name: "on-hero/hero-to",
      fg: token(theme, "--on-hero"),
      bg: token(theme, "--hero-to"),
      min: 3.8,
      max: mode === "light" ? 4.1 : undefined,
    },
    {
      name: "on-hero/(hero-to+scrim)",
      fg: token(theme, "--on-hero"),
      bg: compositeOver(token(theme, "--hero-to"), token(theme, "--hero-scrim")),
      min: 4.5,
    },
    graphic("white/fab-from", "--on-hero", "--fab-from"),
    graphic("white/fab-to", "--on-hero", "--fab-to"),
    graphic("accent-protein-fill/card", "--accent-protein-fill", "--card"),
    graphic("accent-fat-fill/card", "--accent-fat-fill", "--card"),
    graphic("accent-carbs-fill/card", "--accent-carbs-fill", "--card"),
    graphic("accent-water-fill/card", "--accent-water-fill", "--card"),
    graphic("accent-streak-tone/hero-to", "--accent-streak-tone", "--hero-to"),
    graphic("accent-streak-tone/hero-from", "--accent-streak-tone", "--hero-from"),
    text("on-accent/accent-water-button", "--on-accent", "--accent-water-button"),
    text("btn-ink/btn-fill", "--btn-ink", "--btn-fill"),
    text("btn-ink/btn-fill-hover", "--btn-ink", "--btn-fill-hover"),
    text("chip-ink/chip-bg", "--chip-ink", "--chip-bg"),
    text("cream-ink/cream-bg", "--cream-ink", "--cream-bg"),
    text("cream-title/cream-bg", "--cream-title", "--cream-bg"),
    text("cream-quiet/cream-bg", "--cream-quiet", "--cream-bg"),
    text("cream-btn-ink/cream-btn-fill", "--cream-btn-ink", "--cream-btn-fill"),
    text("hero-btn-ink/hero-btn-fill", "--hero-btn-ink", "--hero-btn-fill"),
    graphic("cream-btn-fill/cream-bg", "--cream-btn-fill", "--cream-bg", 3),
    graphic("btn-fill/background", "--btn-fill", "--background", 3),
    graphic("btn-fill/card", "--btn-fill", "--card", 3),
    graphic("btn-fill/surface-mist", "--btn-fill", "--surface-mist", 3),
    graphic("btn-line/background", "--btn-line", "--background", 3),
    graphic("btn-line/card", "--btn-line", "--card", 3),
    {
      name: "on-hero/macro-tile",
      fg: token(theme, "--on-hero"),
      bg: compositeOver(
        compositeOver(compositeOver(token(theme, "--hero-to"), token(theme, "--hero-scrim")), token(theme, "--hero-scrim")),
        "rgba(255,255,255,0.16)",
      ),
      min: 4.5,
    },
  );
  const accent = token(theme, "--accent").replace("#", "");
  list.push({
    name: "accent-ink/weight-badge",
    fg: token(theme, "--accent-ink"),
    bg: compositeOver(
      token(theme, "--card"),
      `rgba(${parseInt(accent.slice(0, 2), 16)}, ${parseInt(accent.slice(2, 4), 16)}, ${parseInt(accent.slice(4, 6), 16)}, 0.14)`,
    ),
    min: 4.5,
  });
  return list;
}

function loadThemes(css: string) {
  const light = decls(extractBlock(css, ":root {"));
  const systemDark = decls(extractBlock(css, 'html:not([data-theme="light"]) {'));
  const explicitDark = decls(extractBlock(css, 'html[data-theme="dark"] {'));
  return { light, systemDark, explicitDark };
}

test("кнопки наряда и открытки сидят на токенах кнопки", () => {
  const root = dirname(cssPath);
  const wardrobe = readFileSync(join(root, "../styles/wardrobe.css"), "utf8");
  const share = readFileSync(join(root, "../components/ShareOutfitCard.tsx"), "utf8");
  const globals = readFileSync(cssPath, "utf8");
  const off = extractBlock(wardrobe, ".cv-wardrobe-switch {");
  const on = extractBlock(wardrobe, ".cv-wardrobe-switch.is-on {");
  const hint = extractBlock(wardrobe, ".cv-wardrobe-switch.is-on small {");
  assert.match(off, /color:\s*var\(--btn-line-ink\)/);
  assert.match(off, /border:[^;]*var\(--btn-line\)/);
  assert.match(on, /background:\s*var\(--btn-fill\)/);
  assert.match(on, /color:\s*var\(--btn-ink\)/);
  assert.match(hint, /color:\s*var\(--btn-ink\)/);
  assert.match(share, /ds-btn--secondary/);
  const secondary = extractBlock(globals, ".ds-btn--secondary {");
  assert.match(secondary, /color:\s*var\(--btn-line-ink\)/);
  assert.match(secondary, /var\(--btn-line\)/);

  const { light, explicitDark } = loadThemes(globals);
  const dark = { ...light, ...explicitDark };
  for (const [mode, theme] of [
    ["light", light],
    ["dark", dark],
  ] as const) {
    const pairs: Array<[string, string, string]> = [
      ["чернила контура на фоне", "--btn-line-ink", "--background"],
      ["чернила контура на карточке", "--btn-line-ink", "--card"],
      ["чернила заливки", "--btn-ink", "--btn-fill"],
    ];
    for (const [name, fg, bg] of pairs) {
      const ratio = contrastRatio(token(theme, fg), token(theme, bg));
      assert.ok(ratio >= 4.5, `${mode} ${name}: ${ratio.toFixed(2)}`);
    }
  }
});

test("обе тёмные палитры совпадают", () => {
  const css = readFileSync(cssPath, "utf8");
  const { systemDark, explicitDark } = loadThemes(css);
  const keys = new Set([...Object.keys(systemDark), ...Object.keys(explicitDark)]);
  for (const key of keys) {
    assert.equal(systemDark[key], explicitDark[key], key);
  }
});

test("ключевые пары проходят порог WCAG", () => {
  const css = readFileSync(cssPath, "utf8");
  const { light, explicitDark } = loadThemes(css);
  const failures: string[] = [];
  for (const [mode, theme] of [
    ["light", light],
    ["dark", { ...light, ...explicitDark }],
  ] as const) {
    for (const pair of pairs(theme, mode)) {
      const ratio = contrastRatio(pair.fg, pair.bg);
      if (ratio + 1e-6 < pair.min || (pair.max !== undefined && ratio > pair.max + 1e-6)) {
        failures.push(`${mode} ${pair.name}: ${ratio.toFixed(2)} не в [${pair.min}, ${pair.max ?? "∞"}]`);
      }
    }
  }
  assert.deepEqual(failures, []);
});

test("уменьшение движения обнуляет новые длительности в трёх местах", () => {
  const css = readFileSync(cssPath, "utf8");
  for (const name of ["--motion-slow", "--motion-ring", "--motion-press"]) {
    const zeros = css.match(new RegExp(`${name}:\\s*0ms`, "g")) ?? [];
    assert.equal(zeros.length, 3, name);
  }
});

test("ключевые кадры объявлены и не анимируют ширину", () => {
  const css = readFileSync(cssPath, "utf8");
  for (const name of ["cv-press", "cv-pop-in", "cv-fade-up", "cv-ring-fill", "cv-wave", "cv-wobble", "cv-bar-grow", "cv-line-draw"]) {
    const body = extractBlock(css, `@keyframes ${name}`);
    assert.doesNotMatch(body, /\b(width|height|box-shadow)\s*:/);
    assert.match(body, /transform|opacity|stroke-dashoffset/);
  }
  const gym = css.indexOf('html:not([data-theme="light"]) .gym-hub-scene');
  const accent = css.indexOf("#1aa6a6", gym);
  const floor = css.indexOf("#101816", gym);
  assert.ok(gym >= 0 && accent > gym && accent - gym < 1200, "палитра зала сдвинулась");
  assert.ok(floor > gym && floor - gym < 1600, "фон зала сдвинулся");
});
