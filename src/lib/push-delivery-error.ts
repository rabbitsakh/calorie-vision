import { createHash } from "node:crypto";

/** Короткий отпечаток id: в лог cron не попадает сам идентификатор. */
export function pushLogUserRef(userId: string): string {
  return createHash("sha256").update(userId).digest("hex").slice(0, 8);
}

const NATIVE_GONE_CODES = new Set([
  "UNREGISTERED",
  "NOT_FOUND",
  "NotRegistered",
  "InvalidRegistration",
]);

const NETWORK_CODES = new Set([
  "ECONNRESET",
  "ECONNREFUSED",
  "ENOTFOUND",
  "EAI_AGAIN",
  "EPIPE",
  "ENETUNREACH",
  "EHOSTUNREACH",
  "ECONNABORTED",
]);

function asRecord(error: unknown): Record<string, unknown> | null {
  if (!error || typeof error !== "object") return null;
  return error as Record<string, unknown>;
}

function readHttpStatus(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value) && value >= 100 && value <= 599) {
    return value;
  }
  if (typeof value === "string" && /^\d{3}$/.test(value)) {
    const parsed = Number(value);
    if (parsed >= 100 && parsed <= 599) return parsed;
  }
  return null;
}

/**
 * HTTP-код из ошибки web-push. Библиотека кладёт его в statusCode,
 * а message всегда «Received unexpected response code» — без числа.
 */
export function pushHttpStatusCode(error: unknown): number | null {
  const row = asRecord(error);
  if (!row) return null;
  const direct = readHttpStatus(row.statusCode) ?? readHttpStatus(row.status);
  if (direct != null) return direct;
  const cause = asRecord(row.cause);
  if (!cause) return null;
  return readHttpStatus(cause.statusCode) ?? readHttpStatus(cause.status);
}

/** 404 и 410 значат, что подписка на стороне push-сервиса больше не существует. */
export function isGonePushStatus(statusCode: number | null): boolean {
  return statusCode === 404 || statusCode === 410;
}

/** Web Push всегда https. Нативный Android-токен — строка без URL. */
export function isNativePushEndpoint(endpoint: string | null | undefined): boolean {
  const value = endpoint?.trim() ?? "";
  return value.length > 0 && !/^https:\/\//i.test(value);
}

function errorCode(error: unknown): string | null {
  const row = asRecord(error);
  if (!row) return null;
  if (typeof row.code === "string" && row.code.trim()) return row.code.trim();
  const cause = asRecord(row.cause);
  if (cause && typeof cause.code === "string" && cause.code.trim()) return cause.code.trim();
  return null;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  const row = asRecord(error);
  return typeof row?.message === "string" ? row.message : "";
}

function errorBody(error: unknown): string {
  const row = asRecord(error);
  if (!row) return "";
  if (typeof row.body === "string") return row.body;
  const cause = asRecord(row.cause);
  return typeof cause?.body === "string" ? cause.body : "";
}

function nativeGoneMarker(error: unknown): string | null {
  const code = errorCode(error);
  if (code && NATIVE_GONE_CODES.has(code)) return code;
  const haystack = `${errorMessage(error)}\n${errorBody(error)}`;
  for (const marker of NATIVE_GONE_CODES) {
    if (haystack.includes(marker)) return marker;
  }
  return null;
}

/**
 * Нативный токен снимаем по своим кодам «устройства больше нет».
 * 5xx и обрыв сети подписку не трогают.
 */
export function isGoneNativePush(error: unknown, endpoint?: string | null): boolean {
  if (!isNativePushEndpoint(endpoint)) return false;
  const statusCode = pushHttpStatusCode(error);
  if (statusCode != null && statusCode >= 500) return false;
  if (isGonePushStatus(statusCode)) return true;
  return nativeGoneMarker(error) != null;
}

export type PushFailureReason =
  | "timeout"
  | "network"
  | "vapid"
  | "invalid-subscription"
  | "no-status";

/**
 * Почему нет HTTP-кода. web-push при таймауте и обрыве сокета бросает обычный
 * Error без statusCode — раньше в лог попадало status=unknown.
 */
export function pushFailureReason(error: unknown): PushFailureReason {
  const code = errorCode(error);
  const message = errorMessage(error);
  if (
    code === "ETIMEDOUT" ||
    code === "ESOCKETTIMEDOUT" ||
    code === "UND_ERR_CONNECT_TIMEOUT" ||
    code === "ABORT_ERR" ||
    message === "Socket timeout" ||
    /timeout/i.test(message)
  ) {
    return "timeout";
  }
  if (code && NETWORK_CODES.has(code)) return "network";
  if (/VAPID keys not configured/i.test(message)) return "vapid";
  if (
    /subscription endpoint must be a string/i.test(message) ||
    /must have 'auth' and 'p256dh' keys/i.test(message) ||
    /must pass in a subscription/i.test(message)
  ) {
    return "invalid-subscription";
  }
  return "no-status";
}

export type PushDeliveryFailure = {
  statusCode: number | null;
  dropSubscription: boolean;
  logLine: string;
};

/**
 * Безопасная строка для ответа и лога cron: код ответа или причина без кода,
 * вид напоминания и укороченный отпечаток пользователя.
 * Без endpoint, ключей и текста ошибки.
 */
export function describePushDeliveryFailure(
  error: unknown,
  context: { userId: string; kind?: string; endpoint?: string | null },
): PushDeliveryFailure {
  const statusCode = pushHttpStatusCode(error);
  const kind = context.kind ? ` kind=${context.kind}` : "";
  const nativeGone = isGoneNativePush(error, context.endpoint);
  const dropSubscription = isGonePushStatus(statusCode) || nativeGone;
  let status: string;
  if (statusCode != null) {
    status = String(statusCode);
  } else if (nativeGone) {
    status = nativeGoneMarker(error) ?? "native-gone";
  } else {
    status = pushFailureReason(error);
  }
  return {
    statusCode,
    dropSubscription,
    logLine: `user=${pushLogUserRef(context.userId)}${kind} status=${status}`,
  };
}
