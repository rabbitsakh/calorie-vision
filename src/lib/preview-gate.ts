/**
 * Закрытие dev/e2e-превью на публичном хосте и отсев сканеров Server Action.
 * В приложении нет `"use server"`: заголовок Next-Action присылают сканеры,
 * а Next на нём пишет failed-to-find-server-action и отвечает ошибкой.
 */

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

/** Первый хост из заголовка Host / X-Forwarded-Host, без порта. */
export function hostnameFromHeader(value: string | null): string | null {
  if (value == null) return null;
  const first = value.split(",")[0]?.trim() ?? "";
  if (!first) return null;
  if (first.startsWith("[")) {
    const end = first.indexOf("]");
    if (end <= 1) return null;
    return first.slice(1, end).toLowerCase();
  }
  const colon = first.lastIndexOf(":");
  const name = colon === -1 ? first : first.slice(0, colon);
  if (!name) return null;
  return name.toLowerCase();
}

export function isLoopbackHostname(hostname: string | null): boolean {
  return hostname != null && LOOPBACK_HOSTS.has(hostname);
}

/** /dev, /e2e и вложенные страницы. /device и /e2e-extra не входят. */
export function isPreviewPath(pathname: string): boolean {
  const path = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  return path === "/dev" || path.startsWith("/dev/") || path === "/e2e" || path.startsWith("/e2e/");
}

export type PreviewAccessInput = {
  nodeEnv: string | undefined;
  host: string | null;
  forwardedHost: string | null;
};

type HeaderSource = { get(name: string): string | null };

/**
 * Решение только по Host и X-Forwarded-Host.
 * X-Forwarded-For, X-Real-IP и адрес сокета не читаем: nginx делает
 * proxy_pass на 127.0.0.1 и всё равно проставляет Host calorievision.ru.
 */
export function previewAccessFromHeaders(
  nodeEnv: string | undefined,
  headers: HeaderSource,
): PreviewAccessInput {
  return {
    nodeEnv,
    host: headers.get("host"),
    forwardedHost: headers.get("x-forwarded-host"),
  };
}

/**
 * true — этот запрос к превью надо закрыть.
 * В development страницы открыты.
 * В production открыт только прямой loopback без публичного X-Forwarded-Host:
 * Playwright в CI ходит в `next start` на 127.0.0.1, а nginx calorievision.ru
 * подставляет публичный Host и X-Forwarded-Host.
 */
export function shouldHidePreviewPage(input: PreviewAccessInput): boolean {
  if (input.nodeEnv !== "production") return false;
  const forwarded = hostnameFromHeader(input.forwardedHost);
  if (forwarded != null && !isLoopbackHostname(forwarded)) return true;
  return !isLoopbackHostname(hostnameFromHeader(input.host));
}

/** Заголовок есть, даже если значение пустое. Отсутствующий заголовок — null. */
export function isNextActionProbe(header: string | null): boolean {
  return header != null;
}

/** Ответ сканеру: не 500 и без разбора id действия. */
export const NEXT_ACTION_REJECTION = {
  status: 404,
  body: "Not Found",
  headers: {
    "content-type": "text/plain; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  },
} as const;
