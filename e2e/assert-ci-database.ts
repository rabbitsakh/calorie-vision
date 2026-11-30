/**
 * Страж CI: схема и тесты идут только в локальную тестовую MySQL.
 * Запуск: node --experimental-strip-types --no-warnings e2e/assert-ci-database.ts
 */
import { assertLocalTestDatabaseUrl } from "./test-database.ts";

const url = process.env.CV_TEST_DATABASE_URL?.trim() ?? "";
if (!url) {
  console.error("CV_TEST_DATABASE_URL не задан");
  process.exit(1);
}
if (process.env.DATABASE_URL?.trim() !== url) {
  console.error("DATABASE_URL должен совпадать с CV_TEST_DATABASE_URL");
  process.exit(1);
}
assertLocalTestDatabaseUrl(url);
console.log("тестовая MySQL: локальный хост, имя базы содержит test");
