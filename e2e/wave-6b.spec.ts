import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

const SCREENS = ["swipe", "swipe-text", "morning", "water", "plates", "share", "season"] as const;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("cv_metrika_consent", "declined");
    localStorage.setItem("cv-onboarding-v1", "1");
  });
});

test("подсказка свайпа, утро, напитки, блины и сезон", async ({ page }) => {
  await page.goto("/dev/wave-6b-preview/?screen=swipe");
  await expect(page.getByText("30", { exact: true })).toBeVisible();
  await page.goto("/dev/wave-6b-preview/?screen=swipe-text");
  await expect(page.getByText("Дни листаются свайпом")).toBeVisible();

  await page.goto("/dev/wave-6b-preview/?screen=morning");
  await expect(page.getByRole("region", { name: "Доброе утро" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Вес 82,4 кг/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Грудь и спина" })).toBeVisible();

  await page.goto("/dev/wave-6b-preview/?screen=water");
  await expect(page.getByRole("radio", { name: "Чай" })).toBeChecked();
  await expect(page.getByRole("button", { name: "Это с калориями" })).toBeVisible();
  await expect(page.getByText("08:10 · Чай · 250 мл")).toBeVisible();

  await page.goto("/dev/wave-6b-preview/?screen=plates");
  await expect(page.getByText("На сторону: 20 + 1,25")).toBeVisible();
  await expect(page.getByText(/Ближайший меньший: 60 кг/)).toBeVisible();

  await page.goto("/dev/wave-6b-preview/?screen=season");
  await expect(page.getByTestId("collection-season")).toContainText("Можно получить");
  await expect(page.getByTestId("collection-season")).toContainText("Снег");
});

test("скриншоты светлой и тёмной темы", async ({ page }) => {
  test.setTimeout(120_000);
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  for (const theme of ["light", "dark"] as const) {
    await page.addInitScript((choice) => {
      localStorage.setItem("cv-theme", choice);
    }, theme);
    await page.emulateMedia({ colorScheme: theme });
    for (const screen of SCREENS) {
      await page.goto(`/dev/wave-6b-preview/?screen=${screen}`);
      await page.evaluate((choice) => {
        document.documentElement.setAttribute("data-theme", choice);
      }, theme);
      if (screen === "share") {
        const card = page.getByRole("img", { name: "Карточка тренировки" });
        await expect(card).toBeVisible();
        if (theme === "light") {
          writeFileSync("/opt/cursor/artifacts/wave6b-workout-card.png", await card.screenshot());
        }
      }
      await page.screenshot({
        path: `/opt/cursor/artifacts/wave6b-${screen}-${theme}.png`,
      });
    }
  }
});
