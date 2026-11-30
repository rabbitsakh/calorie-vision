/**
 * Локальная тестовая MySQL. К проду и к чужим хостам эти тесты не ходят.
 * Адрес задаётся только через CV_TEST_DATABASE_URL, файл .env не читается.
 */

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost"]);

export function readTestDatabaseUrl(): string | null {
  const raw = process.env.CV_TEST_DATABASE_URL?.trim() ?? "";
  if (!raw) return null;
  assertLocalTestDatabaseUrl(raw);
  return raw;
}

export function assertLocalTestDatabaseUrl(raw: string): void {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("CV_TEST_DATABASE_URL не является ссылкой");
  }
  if (url.protocol !== "mysql:") {
    throw new Error("Тестовая база должна быть mysql://");
  }
  if (!LOCAL_HOSTS.has(url.hostname)) {
    throw new Error(`Тестовая MySQL только на localhost, хост «${url.hostname}» отклонён`);
  }
  const name = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (!name || !/test/i.test(name)) {
    throw new Error(`Имя тестовой базы должно содержать «test», получено «${name || "(пусто)"}»`);
  }
  const place = `${url.hostname}${url.pathname}`.toLowerCase();
  if (place.includes("calorievision.ru")) {
    throw new Error("Подключение к продуктовой базе запрещено");
  }
}
