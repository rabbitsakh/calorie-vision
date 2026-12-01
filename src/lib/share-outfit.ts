/**
 * Открытка нового наряда. Рисуется в браузере и никуда не сохраняется.
 * На картинке только маскот, имя наряда и ссылка. Калорий, веса, серии,
 * названий блюд и даты дневника здесь нет.
 */

export const OUTFIT_SHARE_ORIGIN = "https://calorievision.ru";
export const OUTFIT_CARD_SIZE = 1080;
export const OUTFIT_SHARE_BRAND = "Калоринка";

export type OutfitSharePalette = {
  background: string;
  card: string;
  ink: string;
  muted: string;
  accent: string;
};

const PALETTE_VARS = {
  background: "--background",
  card: "--card",
  ink: "--foreground",
  muted: "--muted-strong",
  accent: "--accent",
} as const;

export function buildOutfitShareUrl(code: string | null | undefined, origin = OUTFIT_SHARE_ORIGIN): string {
  const base = (origin.trim() || OUTFIT_SHARE_ORIGIN).replace(/\/+$/, "");
  const trimmed = code?.trim() ?? "";
  if (!trimmed) return base;
  return `${base}/?ref=${encodeURIComponent(trimmed)}`;
}

export function outfitCardCaption(title: string): string {
  return `Мой маскот теперь ${title}`;
}

export function outfitShareText(title: string, url: string): string {
  return `Мой маскот в Калоринке теперь ${title} ${url}`;
}

export function outfitShareFileName(outfitId: string): string {
  const safe = outfitId.replace(/[^a-z0-9-]/gi, "") || "naryad";
  return `kalorinka-${safe}.png`;
}

export type OutfitCardLines = {
  title: string;
  caption: string;
  brand: string;
  url: string;
};

/** Строки, которые реально рисуются. Дневник сюда не передаётся. */
export function outfitCardLines(title: string, url: string): OutfitCardLines {
  return {
    title,
    caption: outfitCardCaption(title),
    brand: OUTFIT_SHARE_BRAND,
    url,
  };
}

type StyleSource = { getPropertyValue(name: string): string };

export function paletteFromStyle(style: StyleSource): OutfitSharePalette | null {
  const palette = {} as OutfitSharePalette;
  for (const [key, cssVar] of Object.entries(PALETTE_VARS) as Array<[keyof OutfitSharePalette, string]>) {
    const value = style.getPropertyValue(cssVar).trim();
    if (!value) return null;
    palette[key] = value;
  }
  return palette;
}

export function shareFontFromStyle(style: StyleSource, fallback: string): string {
  const display = style.getPropertyValue("--font-display").trim();
  const body = style.getPropertyValue("--font-body").trim();
  return display || body || fallback;
}

export type OutfitShareResult = "shared" | "downloaded" | "cancelled" | "failed";

export async function renderOutfitSharePng(input: {
  title: string;
  imageUrl: string;
  shareUrl: string;
  palette: OutfitSharePalette;
  fontFamily: string;
}): Promise<Blob | null> {
  if (typeof document === "undefined") return null;
  const size = OUTFIT_CARD_SIZE;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const lines = outfitCardLines(input.title, input.shareUrl);
  const { palette } = input;
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = palette.card;
  roundRect(ctx, 64, 64, size - 128, size - 128, 56);
  ctx.fill();

  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = palette.accent;
  ctx.beginPath();
  ctx.arc(size / 2, 430, 250, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  try {
    const image = await loadImage(input.imageUrl);
    const box = 520;
    ctx.drawImage(image, (size - box) / 2, 150, box, box);
  } catch {
    return null;
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = palette.ink;
  ctx.font = `700 84px ${input.fontFamily}`;
  ctx.fillText(lines.title, size / 2, 760, size - 180);

  ctx.fillStyle = palette.muted;
  ctx.font = `600 40px ${input.fontFamily}`;
  ctx.fillText(lines.caption, size / 2, 850, size - 180);

  ctx.fillStyle = palette.accent;
  ctx.font = `700 36px ${input.fontFamily}`;
  ctx.fillText(lines.brand, size / 2, 960, size - 180);

  ctx.fillStyle = palette.muted;
  ctx.font = `500 28px ${input.fontFamily}`;
  ctx.fillText(lines.url, size / 2, 1012, size - 160);

  return canvasToBlob(canvas);
}

export async function shareOutfitPng(input: {
  outfitId: string;
  title: string;
  imageUrl: string;
  referralCode: string | null;
  palette: OutfitSharePalette;
  fontFamily: string;
}): Promise<OutfitShareResult> {
  try {
    const url = buildOutfitShareUrl(input.referralCode);
    const blob = await renderOutfitSharePng({
      title: input.title,
      imageUrl: input.imageUrl,
      shareUrl: url,
      palette: input.palette,
      fontFamily: input.fontFamily,
    });
    if (!blob) return "failed";
    const file = new File([blob], outfitShareFileName(input.outfitId), { type: "image/png" });
    const text = outfitShareText(input.title, url);
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function" &&
      navigator.canShare?.({ files: [file] })
    ) {
      await navigator.share({ files: [file], title: OUTFIT_SHARE_BRAND, text });
      return "shared";
    }
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = file.name;
    link.click();
    URL.revokeObjectURL(objectUrl);
    return "downloaded";
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    return "failed";
  }
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/png");
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("mascot"));
    image.src = src;
  });
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}
