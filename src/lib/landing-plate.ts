import { withBasePath } from "@/lib/paths";

/** Ширины кадра героя. Мобильный LCP берёт 480, десктоп — до 520px логических. */
export const PLATE_WIDTHS = [480, 800, 1200] as const;

export const PLATE_SIZES = "(min-width: 900px) 520px, 92vw";

export function plateSrc(width: (typeof PLATE_WIDTHS)[number], ext: "avif" | "webp"): string {
  return withBasePath(`/landing/plate-${width}.${ext}`);
}

export function plateSrcSet(ext: "avif" | "webp"): string {
  return PLATE_WIDTHS.map((width) => `${plateSrc(width, ext)} ${width}w`).join(", ");
}
