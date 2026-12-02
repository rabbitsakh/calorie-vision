/**
 * Контраст токенов волны сундуков. Значения читаются из chests.css.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { contrastRatio } from "./contrast.ts";

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../styles/chests.css"), "utf8");

function extractBlock(marker: string): string {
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
    out[name] = part.slice(idx + 1).trim();
  }
  return out;
}

const light = decls(extractBlock(":root"));
const dark = { ...light, ...decls(extractBlock('html[data-theme="dark"]')) };

function token(theme: Record<string, string>, name: string): string {
  const value = theme[name];
  assert.ok(value, name);
  return value;
}

type Pair = { name: string; fg: string; bg: string; min: number };

function text(theme: Record<string, string>, name: string, fg: string, bg: string): Pair {
  return { name, fg: token(theme, fg), bg: token(theme, bg), min: 4.5 };
}

function graphic(theme: Record<string, string>, name: string, fg: string, bg: string): Pair {
  return { name, fg: token(theme, fg), bg: token(theme, bg), min: 3 };
}

function pairs(theme: Record<string, string>, mode: "light" | "dark"): Pair[] {
  const list: Pair[] = [
    text(theme, "надеть", "--cv-chest-wear-fg", "--cv-chest-wear-bg"),
    text(theme, "надеть hover", "--cv-chest-wear-fg", "--cv-chest-wear-hover-bg"),
    text(theme, "забрать", "--cv-chest-claim-fg", "--cv-chest-claim-bg"),
    text(theme, "забрать на креме", "--cv-chest-claim-fg", "--cv-chest-cream"),
    text(theme, "подсказка", "--cv-chest-hint-fg", "--cv-chest-scene"),
    text(theme, "подсказка тише", "--cv-chest-hint-muted", "--cv-chest-scene"),
    text(theme, "заголовок карточки", "--cv-chest-title", "--cv-chest-cream"),
    text(theme, "описание на белом", "--cv-chest-muted", "--cv-chest-paper"),
    text(theme, "описание на креме", "--cv-chest-muted", "--cv-chest-cream"),
    text(theme, "плашка обычный", "--cv-chest-chip-common-fg", "--cv-chest-chip-common-bg"),
    text(theme, "плашка редкий", "--cv-chest-chip-rare-fg", "--cv-chest-chip-rare-bg"),
    text(theme, "плашка эпический", "--cv-chest-chip-epic-fg", "--cv-chest-chip-epic-bg"),
    text(theme, "плашка легендарный", "--cv-chest-chip-gold-fg", "--cv-chest-chip-gold-bg"),
    text(theme, "слово обычный", "--cv-chest-word-common", "--cv-chest-word-surface"),
    text(theme, "слово редкий", "--cv-chest-word-rare", "--cv-chest-word-surface"),
    text(theme, "слово эпический", "--cv-chest-word-epic", "--cv-chest-word-surface"),
    text(theme, "слово легендарный", "--cv-chest-word-gold", "--cv-chest-word-surface"),
    graphic(theme, "иконка звука вкл", "--cv-chest-icon-fg", "--cv-chest-icon-bg"),
    graphic(theme, "иконка звука выкл", "--cv-chest-icon-off-fg", "--cv-chest-icon-off-bg"),
    graphic(theme, "фон кнопки звука выкл", "--cv-chest-icon-off-bg", "--cv-chest-scene"),
    graphic(theme, "обводка забрать", "--cv-chest-claim-border", "--cv-chest-claim-bg"),
    graphic(theme, "рамка обычный", "--cv-chest-border-common", mode === "dark" ? "--cv-chest-word-surface" : "--cv-chest-paper"),
    graphic(theme, "рамка редкий", "--cv-chest-border-rare", mode === "dark" ? "--cv-chest-word-surface" : "--cv-chest-paper"),
    graphic(theme, "рамка эпический", "--cv-chest-border-epic", mode === "dark" ? "--cv-chest-word-surface" : "--cv-chest-paper"),
    graphic(theme, "рамка легендарный", "--cv-chest-border-gold", mode === "dark" ? "--cv-chest-word-surface" : "--cv-chest-paper"),
    graphic(theme, "рамка закрытого", "--cv-chest-locked-border", mode === "dark" ? "--cv-chest-word-surface" : "--cv-chest-paper"),
  ];
  return list;
}

for (const mode of ["light", "dark"] as const) {
  const theme = mode === "light" ? light : dark;
  for (const pair of pairs(theme, mode)) {
    test(`${mode}: ${pair.name} ≥ ${pair.min}`, () => {
      const ratio = contrastRatio(pair.fg, pair.bg);
      assert.ok(ratio + 1e-6 >= pair.min, `${pair.fg} на ${pair.bg} = ${ratio.toFixed(2)}`);
    });
  }
}
