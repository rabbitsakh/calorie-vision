/**
 * Контраст по WCAG 2.x: относительная яркость и отношение (L1+0.05)/(L2+0.05).
 * Цвета — #rgb, #rrggbb или rgba()/rgb().
 */

export type Rgb = { r: number; g: number; b: number; a: number };

function channel(value: number): number {
  const s = value / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function parseColor(input: string): Rgb {
  const text = input.trim().toLowerCase();
  const hex = text.startsWith("#") ? text.slice(1) : "";
  if (hex.length === 3 || hex.length === 4) {
    const [r, g, b, a = "f"] = hex.split("");
    return {
      r: parseInt(r + r, 16),
      g: parseInt(g + g, 16),
      b: parseInt(b + b, 16),
      a: parseInt(a + a, 16) / 255,
    };
  }
  if (hex.length === 6 || hex.length === 8) {
    return {
      r: parseInt(hex.slice(0, 2), 16),
      g: parseInt(hex.slice(2, 4), 16),
      b: parseInt(hex.slice(4, 6), 16),
      a: hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1,
    };
  }
  const fn = text.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/);
  if (!fn) throw new Error(`Не понял цвет: ${input}`);
  return {
    r: Number(fn[1]),
    g: Number(fn[2]),
    b: Number(fn[3]),
    a: fn[4] === undefined ? 1 : Number(fn[4]),
  };
}

export function relativeLuminance(color: string): number {
  const { r, g, b } = parseColor(color);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Отношение контраста двух непрозрачных цветов. Порядок не важен. */
export function contrastRatio(hexA: string, hexB: string): number {
  const a = relativeLuminance(hexA);
  const b = relativeLuminance(hexB);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

/** Накладывает overlay на непрозрачную подложку (альфа overlay). */
export function compositeOver(base: string, overlay: string): string {
  const under = parseColor(base);
  const over = parseColor(overlay);
  const a = over.a;
  const r = clampByte(over.r * a + under.r * (1 - a));
  const g = clampByte(over.g * a + under.g * (1 - a));
  const b = clampByte(over.b * a + under.b * (1 - a));
  const hex = (n: number) => n.toString(16).padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}
