/**
 * Seasonal + event mascot skins (Duo-style outfits).
 */

export type MascotSkinId =
  | "default"
  | "winter"
  | "spring"
  | "summer"
  | "autumn"
  | "newyear"
  | "halloween"
  | "feb23"
  | "march8"
  | "valentine"
  | "cosmonaut"
  | "victory"
  | "knowledge";

/** Обычные наряды гардероба. Своих .riv нет. Кадры — по стадии фигуры, все 7 поз. */
export const MASCOT_OUTFIT_IDS = [
  "sport",
  "swimmer",
  "chef",
  "scientist",
  "detective",
  "hiker",
  "biker",
  "pajama",
  "hero",
  "gardener",
  "artist",
  "fisher",
  "sailor",
  "dedmoroz",
  "skier",
  "rain",
] as const;

export type MascotOutfitId = (typeof MASCOT_OUTFIT_IDS)[number];

/** Пасхалки гардероба. Не входят в пул сундука и в обычный каталог из 16 нарядов. */
export const SECRET_OUTFIT_IDS = ["earlybird", "beloved", "cashier"] as const;

export type SecretOutfitId = (typeof SECRET_OUTFIT_IDS)[number];

/**
 * Праздничные вещи. Не надеваются сами по дате: их дают за запись еды
 * и после этого можно носить в любой день. birthday — новый id.
 */
export const HOLIDAY_OUTFIT_IDS = ["newyear", "feb23", "march8", "halloween", "birthday"] as const;

export type HolidayOutfitId = (typeof HOLIDAY_OUTFIT_IDS)[number];

/** Сезонный скин, обычный наряд, секрет или праздничная вещь. */
export type MascotLookId = MascotSkinId | MascotOutfitId | SecretOutfitId | HolidayOutfitId;

export type MascotRendererMode = "auto" | "rive" | "art";

const OUTFIT_ID_SET = new Set<string>(MASCOT_OUTFIT_IDS);
const SECRET_ID_SET = new Set<string>(SECRET_OUTFIT_IDS);
const HOLIDAY_ID_SET = new Set<string>(HOLIDAY_OUTFIT_IDS);

export function isMascotOutfitId(value: string | null | undefined): value is MascotOutfitId {
  return Boolean(value && OUTFIT_ID_SET.has(value));
}

export function isSecretOutfitId(value: string | null | undefined): value is SecretOutfitId {
  return Boolean(value && SECRET_ID_SET.has(value));
}

export function isHolidayOutfitId(value: string | null | undefined): value is HolidayOutfitId {
  return Boolean(value && HOLIDAY_ID_SET.has(value));
}

/** Наряд с собственными кадрами: обычный, секретный или праздничный. Своего .riv нет. */
export function isIllustratedOutfitId(
  value: string | null | undefined,
): value is MascotOutfitId | SecretOutfitId | HolidayOutfitId {
  return isMascotOutfitId(value) || isSecretOutfitId(value) || isHolidayOutfitId(value);
}

export type MascotSkinMeta = {
  id: MascotSkinId;
  label: string;
  /** Optional Rive asset at /mascot/{id}.riv */
  rivFile: string;
};

export const MASCOT_SKINS: Record<MascotSkinId, MascotSkinMeta> = {
  default: { id: "default", label: "Обычный", rivFile: "default.riv" },
  winter: { id: "winter", label: "Зима", rivFile: "winter.riv" },
  spring: { id: "spring", label: "Весна", rivFile: "spring.riv" },
  summer: { id: "summer", label: "Лето", rivFile: "summer.riv" },
  autumn: { id: "autumn", label: "Осень", rivFile: "autumn.riv" },
  newyear: { id: "newyear", label: "Новый год", rivFile: "newyear.riv" },
  halloween: { id: "halloween", label: "Хэллоуин", rivFile: "halloween.riv" },
  valentine: { id: "valentine", label: "14 февраля", rivFile: "valentine.riv" },
  feb23: { id: "feb23", label: "23 февраля", rivFile: "feb23.riv" },
  march8: { id: "march8", label: "8 марта", rivFile: "march8.riv" },
  cosmonaut: { id: "cosmonaut", label: "День космонавтики", rivFile: "cosmonaut.riv" },
  victory: { id: "victory", label: "9 мая", rivFile: "victory.riv" },
  knowledge: { id: "knowledge", label: "1 сентября", rivFile: "knowledge.riv" },
};

export const MASCOT_SKIN_IDS = Object.keys(MASCOT_SKINS) as MascotSkinId[];

/** Full art pose set shipped for seasonal / event packs. */
export const MASCOT_ART_FULL_POSES = [
  "idle",
  "cheer",
  "pet",
  "streak",
  "goal",
  "empty",
  "tip",
] as const;

/** У каждого обычного наряда полный набор поз на каждой стадии фигуры. */
export const MASCOT_OUTFIT_POSES: Record<MascotOutfitId, typeof MASCOT_ART_FULL_POSES> =
  Object.fromEntries(MASCOT_OUTFIT_IDS.map((id) => [id, MASCOT_ART_FULL_POSES])) as Record<
    MascotOutfitId,
    typeof MASCOT_ART_FULL_POSES
  >;

/** Northern-hemisphere seasons (month 0–11). */
export function seasonalSkinForMonth(month: number): MascotSkinId {
  if (month === 11 || month <= 1) return "winter";
  if (month <= 4) return "spring";
  if (month <= 7) return "summer";
  if (month <= 10) return "autumn";
  return "default";
}

/** Limited event windows (Russia-friendly). Events override seasons. */
export function eventSkinForDate(date: Date): MascotSkinId | null {
  const month = date.getMonth();
  const day = date.getDate();

  // Valentine's Day: 13–15 Feb
  if (month === 1 && day >= 13 && day <= 15) {
    return "valentine";
  }

  // 23 февраля, 8 марта, Хэллоуин и Новый год больше не надеваются сами:
  // это вещи гардероба за запись еды в праздничный день.

  // Cosmonautics Day: 11–13 Apr
  if (month === 3 && day >= 11 && day <= 13) {
    return "cosmonaut";
  }

  // Victory Day: 7–10 May
  if (month === 4 && day >= 7 && day <= 10) {
    return "victory";
  }

  // Knowledge Day: 31 Aug – 2 Sep
  if ((month === 7 && day >= 31) || (month === 8 && day <= 2)) {
    return "knowledge";
  }

  return null;
}

export function parseMascotSkinId(raw: string | null | undefined): MascotSkinId | null {
  if (!raw) return null;
  const key = raw.trim().toLowerCase() as MascotSkinId;
  return MASCOT_SKIN_IDS.includes(key) ? key : null;
}

export function parseMascotLookId(raw: string | null | undefined): MascotLookId | null {
  const skin = parseMascotSkinId(raw);
  if (skin) return skin;
  if (!raw) return null;
  const key = raw.trim().toLowerCase();
  if (isMascotOutfitId(key) || isSecretOutfitId(key) || isHolidayOutfitId(key)) return key;
  return null;
}

export function resolveMascotSkin(
  date: Date = new Date(),
  override?: MascotSkinId | null,
): MascotSkinId {
  if (override) return override;
  const envOverride = parseMascotSkinId(
    typeof process !== "undefined" ? process.env.NEXT_PUBLIC_MASCOT_SKIN : null,
  );
  if (envOverride) return envOverride;
  return eventSkinForDate(date) ?? seasonalSkinForMonth(date.getMonth());
}

export function mascotRivUrl(skin: MascotSkinId): string {
  return `/mascot/${MASCOT_SKINS[skin].rivFile}`;
}

export function resolveMascotRendererMode(): MascotRendererMode {
  const raw = (
    typeof process !== "undefined" ? process.env.NEXT_PUBLIC_MASCOT_RENDERER : null
  )
    ?.trim()
    .toLowerCase();
  if (raw === "rive" || raw === "art" || raw === "auto") return raw;
  return "auto";
}

/** Rive is for md+ interactive contexts; sm icons and reduced motion stay on art. */
export function shouldUseMascotRive(opts: {
  mode?: MascotRendererMode;
  size: "sm" | "md" | "lg" | "xl";
  reducedMotion: boolean;
  riveAvailable: boolean;
}): boolean {
  const mode = opts.mode ?? resolveMascotRendererMode();
  if (opts.reducedMotion || opts.size === "sm") return false;
  if (mode === "art") return false;
  if (mode === "rive") return opts.riveAvailable;
  return opts.riveAvailable;
}

export function mascotSkinClass(skin: MascotSkinId): string {
  return skin === "default" ? "" : `mascot-skin-${skin}`;
}
