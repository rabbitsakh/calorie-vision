/* eslint-disable no-restricted-globals */

/**
 * Сервис-воркер Calorie Vision.
 *
 * Новая версия не перехватывает открытую вкладку: нет skipWaiting на install
 * и нет clients.claim. Активация — когда вкладки закрыты, либо по явному
 * сообщению SKIP_WAITING от регистратора в первые секунды следующего запуска.
 * Пуш и клики по уведомлениям остаются на этом же файле и том же scope.
 *
 * Лимиты кэша держать рядом с STATIC_CACHE_LIMIT / SHELL_CACHE_LIMIT
 * в src/lib/register-service-worker.ts.
 */

/** Derive Next.js basePath from where this SW is registered (`…/sw.js`). */
function swBasePath() {
  const path = self.location.pathname || "";
  if (path.endsWith("/sw.js")) {
    return path.slice(0, -"/sw.js".length);
  }
  return "";
}

function withBase(path) {
  const base = swBasePath();
  if (!path.startsWith("/")) {
    return `${base}/${path}`;
  }
  return `${base}${path}`;
}

/** Shell + static asset cache — bump when strategy or icons change. */
const CACHE_NAME = "cv-shell-v13";
const STATIC_CACHE = "cv-static-v13";
const STATIC_CACHE_LIMIT = 160;
const SHELL_CACHE_LIMIT = 40;
/** Bump with logo/icon releases so precache + notifications pick new assets. */
const ICON_VER = "2.2.1";

const SHELL_ROUTES = [
  "/",
  "/ration",
  "/collection",
  "/stats",
  "/weight",
  "/profile",
  "/plan",
  "/workouts",
  "/wardrobe",
  "/install",
];

function iconUrl(path) {
  return `${withBase(path)}?v=${ICON_VER}`;
}

function shellPathnames() {
  const paths = [];
  for (const route of SHELL_ROUTES) {
    const full = withBase(route);
    paths.push(full);
    if (!full.endsWith("/")) paths.push(`${full}/`);
  }
  return paths;
}

function precacheUrls() {
  return [
    ...shellPathnames(),
    withBase("/manifest.json"),
    iconUrl("/icon-192.png"),
    iconUrl("/icon-512.png"),
    iconUrl("/apple-icon.png"),
    iconUrl("/favicon-120.png"),
    withBase("/favicon.ico"),
    withBase("/favicon.svg"),
    withBase("/brand-mark.webp?v=b1"),
  ];
}

function offlinePage() {
  const home = withBase("/") || "/";
  const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Нет сети</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;font-family:system-ui,sans-serif;background:#fff7ef;color:#1f1a16;text-align:center}a{color:#0b7a72;font-weight:700}@media (prefers-color-scheme:dark){body{background:#14110f;color:#fbf4ee}a{color:#b7f3ec}}</style></head><body><main><h1>Нет сети</h1><p>Страница откроется, когда появится соединение.</p><p><a href="${home}">На главную</a></p></main></body></html>`;
  return new Response(html, {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function isNavigate(request) {
  if (request.mode === "navigate") return true;
  const accept = request.headers.get("accept") || "";
  return accept.includes("text/html");
}

function isShellPath(pathname) {
  if (shellPathnames().includes(pathname)) return true;
  return (
    pathname === withBase("/manifest.json") ||
    pathname === withBase("/icon-192.png") ||
    pathname === withBase("/icon-512.png") ||
    pathname === withBase("/apple-icon.png") ||
    pathname === withBase("/favicon.png") ||
    pathname === withBase("/favicon-120.png") ||
    pathname === withBase("/favicon.ico") ||
    pathname === withBase("/favicon.svg") ||
    pathname === withBase("/brand-mark.webp")
  );
}

function isNextStatic(pathname) {
  return pathname.includes("/_next/static/");
}

/** keys() идёт от старых к новым. Удаляем самые старые, пока не влезем в лимит. */
function trimCache(cache, limit) {
  return cache.keys().then((keys) => {
    if (keys.length <= limit) return undefined;
    const excess = keys.length - limit;
    return Promise.all(keys.slice(0, excess).map((key) => cache.delete(key)));
  });
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        precacheUrls().map((url) =>
          cache.add(url).catch(() => {
            // Нет файла или сеть оборвалась на установке — пропускаем.
          }),
        ),
      ).then(() => trimCache(cache, SHELL_CACHE_LIMIT)),
    ),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then(async (keys) => {
      await Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME && key !== STATIC_CACHE)
          .map((key) => caches.delete(key)),
      );
      const shell = await caches.open(CACHE_NAME);
      await trimCache(shell, SHELL_CACHE_LIMIT);
      const stat = await caches.open(STATIC_CACHE);
      await trimCache(stat, STATIC_CACHE_LIMIT);
    }),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Хешированные чанки Next — cache-first, с потолком на число записей.
  if (isNextStatic(url.pathname)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) {
          void cache
            .put(request, response.clone())
            .then(() => trimCache(cache, STATIC_CACHE_LIMIT));
        }
        return response;
      }),
    );
    return;
  }

  if (!isShellPath(url.pathname)) {
    if (!isNavigate(request)) return;
    event.respondWith(fetch(request).catch(() => offlinePage()));
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      try {
        const response = await fetch(request);
        if (response.ok) {
          void cache
            .put(request, response.clone())
            .then(() => trimCache(cache, SHELL_CACHE_LIMIT));
        }
        return response;
      } catch (error) {
        if (cached) return cached;
        if (isNavigate(request)) return offlinePage();
        throw error;
      }
    }),
  );
});

self.addEventListener("push", (event) => {
  let data = { title: "Calorie Vision", body: "Напоминание", url: withBase("/") };
  try {
    if (event.data) {
      data = { ...data, ...event.data.json() };
    }
  } catch {
    // use defaults
  }

  const targetUrl = data.url ?? withBase("/");

  const actions = Array.isArray(data.actions)
    ? data.actions
        .filter((item) => item && typeof item.action === "string" && typeof item.title === "string")
        .slice(0, 2)
        .map((item) => ({ action: item.action, title: item.title }))
    : [];
  const meta = data.meta && typeof data.meta === "object" ? data.meta : {};

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: iconUrl("/icon-192.png"),
      badge: iconUrl("/icon-192.png"),
      tag: data.tag ?? "cv-reminder",
      actions,
      data: { url: targetUrl, ...meta },
    }),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }
  if (data.type === "cv-rest-clear") {
    event.waitUntil(
      self.registration.getNotifications({ tag: "cv-rest" }).then((notes) => {
        notes.forEach((note) => note.close());
      }),
    );
  }
});

function focusNotificationUrl(url) {
  return self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
    for (const client of clients) {
      if ("focus" in client) {
        client.navigate(url);
        return client.focus();
      }
    }
    if (self.clients.openWindow) {
      return self.clients.openWindow(url);
    }
  });
}

self.addEventListener("notificationclick", (event) => {
  const note = event.notification.data || {};
  const kind = note.kind;
  if (kind === "rest" && (event.action === "add30" || event.action === "skip")) {
    event.notification.close();
    event.waitUntil(
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
        clients.forEach((client) => {
          client.postMessage({ type: "cv-rest", action: event.action });
        });
        const opener = clients[0];
        if (opener && "focus" in opener) return opener.focus();
      }),
    );
    return;
  }
  const url = note.url ?? withBase("/");
  if (event.action === "add_water") {
    const date = typeof note.date === "string" ? note.date : "";
    const ml = Number(note.ml) || 250;
    const clientRequestId =
      typeof note.clientRequestId === "string" ? note.clientRequestId : "";
    event.notification.close();
    event.waitUntil(
      fetch(withBase("/api/water"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, ml, clientRequestId }),
      })
        .then((resp) => (resp.ok ? undefined : focusNotificationUrl(url)))
        .catch(() => focusNotificationUrl(url)),
    );
    return;
  }
  if (event.action === "like_yesterday") {
    event.notification.close();
    event.waitUntil(
      fetch(withBase("/api/meals/copy"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromDate: note.fromDate,
          toDate: note.toDate,
          mealType: note.mealType,
        }),
      })
        .then((resp) => (resp.ok ? undefined : focusNotificationUrl(url)))
        .catch(() => focusNotificationUrl(url)),
    );
    return;
  }
  event.notification.close();
  event.waitUntil(focusNotificationUrl(url));
});
