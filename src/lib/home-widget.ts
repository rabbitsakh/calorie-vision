/**
 * Снимок виджета и решение «записать стакан / открыть приложение / в очередь».
 * Натив следует этим правилам. Токены и cookie здесь не появляются.
 */

import { calorieRing } from "@/lib/home-screen";
import { energyBand } from "@/lib/energy-display";
import { formatWaterOf } from "@/lib/water-display";
import { displayLookForEquipped } from "@/lib/situation-outfit";
import type { WardrobeEquipped } from "@/lib/mascot-outfits";
import type { MascotOutfitId } from "@/lib/mascot-skin";
import { normalizeClientRequestId } from "@/lib/meal-request-id";

export const WIDGET_WATER_ML = 250;
export const WIDGET_OPEN_HINT = "Откройте Калоринку";
export const WIDGET_API_PATH = "/api/water";

export type HomeWidgetTheme = "light" | "dark";

export type HomeWidgetPayload = {
  known: boolean;
  statusText: string;
  hideNumbers: boolean;
  waterMl: number;
  waterTarget: number;
  waterLine: string;
  outfitId: string;
  theme: HomeWidgetTheme;
  timeZone: string;
};

/** Строка дня. В «без цифр» нет чисел. Пустой снимок — приглашение открыть приложение. */
export function widgetStatusLine(input: {
  known: boolean;
  hideNumbers: boolean;
  eaten: number;
  target: number | null;
}): string {
  if (!input.known) return WIDGET_OPEN_HINT;
  const eaten = Number.isFinite(input.eaten) ? Math.max(0, input.eaten) : 0;
  if (input.hideNumbers) return energyBand({ eaten, target: input.target }).word;
  const ring = calorieRing(eaten, input.target);
  if (ring.caption === "осталось" || ring.caption === "сверх") {
    return `${ring.caption} ${ring.value} ккал`;
  }
  return `${ring.value} ккал`;
}

export function widgetWaterLine(ml: number, target: number): string {
  const current = Number.isFinite(ml) ? Math.max(0, Math.round(ml)) : 0;
  const goal = Number.isFinite(target) ? Math.max(0, Math.round(target)) : 0;
  if (goal > 0) return formatWaterOf(current, goal);
  if (current > 0) return `${current} мл`;
  return "";
}

export function widgetOutfitId(input: {
  equipped: WardrobeEquipped;
  situation: MascotOutfitId | null;
  seasonal: string;
}): string {
  const look = displayLookForEquipped(input.equipped, input.situation);
  if (look) return look;
  const seasonal = input.seasonal.trim();
  return seasonal || "default";
}

export function buildHomeWidgetPayload(input: {
  known: boolean;
  hideNumbers: boolean;
  eaten: number;
  target: number | null;
  waterMl: number;
  waterTarget: number;
  outfitId: string;
  theme: HomeWidgetTheme;
  timeZone: string;
}): HomeWidgetPayload {
  return {
    known: input.known,
    statusText: widgetStatusLine(input),
    hideNumbers: input.hideNumbers,
    waterMl: Math.max(0, Math.round(input.waterMl || 0)),
    waterTarget: Math.max(0, Math.round(input.waterTarget || 0)),
    waterLine: input.known ? widgetWaterLine(input.waterMl, input.waterTarget) : "",
    outfitId: input.outfitId || "default",
    theme: input.theme === "dark" ? "dark" : "light",
    timeZone: input.timeZone || "UTC",
  };
}

/** Кука сессии сайта. Пустое значение не считается входом. */
export function cookieHeaderHasSession(header: string | null | undefined): boolean {
  if (!header) return false;
  const match = header.match(
    /(?:^|[;\s])(?:__Host-|__Secure-)?(?:next-auth|authjs)\.session-token=([^;\s]*)/,
  );
  const value = match?.[1]?.trim() ?? "";
  return value.length > 0 && value !== "deleted";
}

export function buildWidgetWaterBody(input: {
  date: string;
  clientRequestId: string;
  ml?: number;
}): { date: string; ml: number; clientRequestId: string } {
  return {
    date: input.date,
    ml: input.ml ?? WIDGET_WATER_ML,
    clientRequestId: input.clientRequestId,
  };
}

export type WidgetWaterDecision =
  | { type: "open-app"; reason: "no-session" | "unauthorized" | "rejected" }
  | { type: "posted"; clientRequestId: string }
  | { type: "outbox"; clientRequestId: string }
  | { type: "duplicate"; clientRequestId: string };

/**
 * Один тап. Повтор того же clientRequestId, уже лежащего в очереди, второй стакан не ставит.
 * 401 и отсутствие сессии приложение открывают, воду обходом не пишут.
 */
export function decideWidgetWater(input: {
  hasSession: boolean;
  httpStatus: number | null;
  clientRequestId: string;
  alreadyQueued: boolean;
}): WidgetWaterDecision {
  const clientRequestId = input.clientRequestId;
  if (!input.hasSession) return { type: "open-app", reason: "no-session" };
  const status = input.httpStatus;
  if (status === 401 || status === 403) return { type: "open-app", reason: "unauthorized" };
  if (status != null && status >= 200 && status < 300) return { type: "posted", clientRequestId };
  if (input.alreadyQueued) return { type: "duplicate", clientRequestId };
  if (status == null || status === 408 || status === 429 || status >= 500) {
    return { type: "outbox", clientRequestId };
  }
  return { type: "open-app", reason: "rejected" };
}

/** Повтор уже поставленного черновика: 2xx снимает его, сеть оставляет, 401 открывает приложение. */
export function decideWidgetWaterFlush(input: {
  hasSession: boolean;
  httpStatus: number | null;
}): "remove" | "keep" | "open-app" {
  if (!input.hasSession || input.httpStatus === 401 || input.httpStatus === 403) return "open-app";
  if (input.httpStatus != null && input.httpStatus >= 200 && input.httpStatus < 300) return "remove";
  return "keep";
}

export type WidgetWaterDraft = {
  id: string;
  kind: "failed-water";
  createdAt: string;
  selectedDate: string;
  ml: number;
  clientRequestId: string;
};

export type WidgetWaterOutboxOp = {
  id: string;
  queue: "water";
  createdAt: string;
  clientRequestId: string;
  dependsOn: null;
  attempts: 0;
  lastError: null;
  nextAttemptAt: null;
  terminal: false;
  item: WidgetWaterDraft;
};

/** Тот же черновик, который enqueueWaterDraft кладёт в cv-outbox-v1. */
export function widgetWaterOutboxOp(input: {
  draftId: string;
  clientRequestId: string;
  date: string;
  createdAt: string;
  ml?: number;
}): WidgetWaterOutboxOp {
  const ml = input.ml ?? WIDGET_WATER_ML;
  const item: WidgetWaterDraft = {
    id: input.draftId,
    kind: "failed-water",
    createdAt: input.createdAt,
    selectedDate: input.date,
    ml,
    clientRequestId: input.clientRequestId,
  };
  return {
    id: input.draftId,
    queue: "water",
    createdAt: input.createdAt,
    clientRequestId: input.clientRequestId,
    dependsOn: null,
    attempts: 0,
    lastError: null,
    nextAttemptAt: null,
    terminal: false,
    item,
  };
}

type ExistingDraft = { clientRequestId?: string | null };

function draftFromUnknown(value: unknown): WidgetWaterDraft | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const item = row.item && typeof row.item === "object" ? (row.item as Record<string, unknown>) : row;
  if (item.kind !== "failed-water") return null;
  const clientRequestId = normalizeClientRequestId(item.clientRequestId);
  const selectedDate = typeof item.selectedDate === "string" ? item.selectedDate : "";
  const ml = typeof item.ml === "number" ? Math.round(item.ml) : 0;
  const id = typeof item.id === "string" && item.id ? item.id : clientRequestId;
  const createdAt = typeof item.createdAt === "string" ? item.createdAt : "";
  if (!clientRequestId || !selectedDate || ml < 1 || ml > 5000 || !id) return null;
  return { id, kind: "failed-water", createdAt, selectedDate, ml, clientRequestId };
}

export function planWidgetWaterAbsorb(
  existing: readonly ExistingDraft[],
  incoming: unknown,
): { drafts: WidgetWaterDraft[]; acceptedIds: string[] } {
  const rows = Array.isArray(incoming) ? incoming : [];
  const seen = new Set(
    existing
      .map((item) => normalizeClientRequestId(item.clientRequestId))
      .filter((id): id is string => Boolean(id)),
  );
  const drafts: WidgetWaterDraft[] = [];
  const acceptedIds: string[] = [];
  for (const row of rows) {
    const draft = draftFromUnknown(row);
    if (!draft) continue;
    acceptedIds.push(draft.clientRequestId);
    if (seen.has(draft.clientRequestId)) continue;
    seen.add(draft.clientRequestId);
    drafts.push(draft);
  }
  return { drafts, acceptedIds };
}
