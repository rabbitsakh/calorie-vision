import { defineConfig, devices } from "@playwright/test";
import { IPHONE_STORAGE_PATH } from "./e2e/iphone-user";

/**
 * Гостевые сценарии остаются на Desktop Chrome.
 * Проект iphone — WebKit, устройство iPhone: вода и сундук.
 * Для них нужны запущенное приложение и CV_TEST_DATABASE_URL
 * (локальная тестовая MySQL, не прод).
 * Запуск: npx playwright test
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.spec.ts",
  globalSetup: "./e2e/global-setup.ts",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      testIgnore: /iphone-.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "iphone",
      testMatch: /iphone-.*\.spec\.ts/,
      use: {
        ...devices["iPhone 13"],
        storageState: IPHONE_STORAGE_PATH,
      },
    },
  ],
});
