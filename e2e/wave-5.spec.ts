import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";

test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("cv_metrika_consent", "declined");
    localStorage.setItem("cv-onboarding-v1", "1");
    localStorage.setItem("gamificationQuiet", "0");
  });
});

test("Прогресс: отчёт, период, таблица графика, путь и коллекция", async ({ page }) => {
  await page.goto("/dev/wave-5-preview/");
  await expect(page.getByRole("heading", { name: "Прогресс" })).toBeVisible();
  await expect(page.getByTestId("weekly-report")).toBeVisible();
  await expect(page.getByTestId("water-habit-caption")).toHaveText(/День по воде засчитан/);

  await page.getByRole("tab", { name: "30 дней" }).click();
  await expect(page.getByTestId("workout-period")).toContainText("8 тренировок");
  await expect(page.getByTestId("weekly-report")).toHaveCount(0);
  await page.getByRole("tab", { name: "7 дней" }).click();
  await expect(page.getByTestId("weekly-report")).toBeVisible();

  const chart = page.getByRole("img", { name: /Калории/ });
  await expect(chart).toBeVisible();
  await page.getByRole("button", { name: "Таблица" }).click();
  await expect(page.getByRole("table")).toBeVisible();

  await page.getByRole("button", { name: "Как считается" }).click();
  await expect(page.getByRole("dialog", { name: "Как считается" })).toBeVisible();
  await expect(page.getByText("День засчитан, если есть хотя бы одна запись еды")).toBeVisible();
  await page.getByRole("button", { name: "Закрыть", exact: true }).click();

  await page.getByRole("link", { name: "План недели" }).click();
  await expect(page.locator("#plan-week")).toBeVisible();
  await page.getByRole("link", { name: "Коллекция" }).click();
  await expect(page).toHaveURL(/\/collection\/?$/);
});

test("скриншоты светлой и тёмной темы", async ({ page }) => {
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  for (const theme of ["light", "dark"] as const) {
    await page.addInitScript((choice) => {
      localStorage.setItem("cv-theme", choice);
    }, theme);
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/dev/wave-5-preview/");
    await page.evaluate((choice) => {
      document.documentElement.setAttribute("data-theme", choice);
    }, theme);
    await expect(page.getByTestId("my-path")).toBeVisible();
    await page.screenshot({
      path: `/opt/cursor/artifacts/wave5-progress-${theme}.png`,
      fullPage: true,
    });
    await page.getByRole("button", { name: "Как считается" }).click();
    await expect(page.getByRole("dialog", { name: "Как считается" })).toBeVisible();
    await page.screenshot({
      path: `/opt/cursor/artifacts/wave5-how-counted-${theme}.png`,
    });
  }
});
