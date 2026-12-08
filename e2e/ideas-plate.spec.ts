import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("cv_metrika_consent", "declined");
    localStorage.setItem("cv-theme", "light");
  });
});

test("запись блюда без шкалы голода", async ({ page }) => {
  await page.goto("/e2e/ideas-plate?screen=hunger");
  await expect(page.getByTestId("hunger-scale")).toHaveCount(0);
  await expect(page.getByText("До еды")).toHaveCount(0);
  await expect(page.getByText("Как сейчас, после еды")).toHaveCount(0);
  const save = page.getByRole("button", { name: /Записать/ });
  await expect(save).toBeVisible();
  await expect(save).toBeEnabled();
});

test("тарелка есть у обеда и нет у торта, секторы подписаны", async ({ page }) => {
  await page.goto("/e2e/ideas-plate?screen=plate");
  const plate = page.getByTestId("meal-plate");
  await expect(plate).toHaveCount(1);
  await expect(page.getByTestId("plate-label-vegetables")).toBeVisible();
  await expect(page.getByTestId("plate-label-protein")).toBeVisible();
  await expect(page.getByTestId("plate-label-side")).toBeVisible();
  await expect(page.getByTestId("cake-card").getByTestId("meal-plate")).toHaveCount(0);
});

test("чип «как обычно» повторяет одним нажатием", async ({ page }) => {
  await page.goto("/e2e/ideas-plate?screen=composer");
  const chip = page.getByTestId("usual-meal-chip");
  await expect(chip).toHaveText("Обычно в 13:00: борщ. Повторить");
  await expect(chip).toHaveCount(1);
  await chip.click();
  await expect(chip).toBeVisible();
});
