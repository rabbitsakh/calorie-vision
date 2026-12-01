import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("cv_metrika_consent", "declined");
    localStorage.setItem("cv-theme", "light");
  });
});

test("шкала голода не блокирует запись", async ({ page }) => {
  await page.goto("/e2e/ideas-plate?screen=hunger");
  await expect(page.getByTestId("hunger-scale")).toBeVisible();
  await expect(page.getByRole("radio", { name: "1: совсем не голоден" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "5: очень голоден" })).toBeVisible();
  const save = page.getByRole("button", { name: /Записать/ });
  await expect(save).toBeVisible();
  await page.getByRole("radio", { name: "4: голоден" }).click();
  await expect(save).toBeEnabled();
  await page.getByText("Как сейчас, после еды").click();
  await expect(page.getByRole("radiogroup", { name: "Голод после еды" })).toBeVisible();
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

test("радуга показывает 0 из 5 и 5 из 5", async ({ page }) => {
  await page.goto("/e2e/ideas-plate?screen=rainbow");
  await expect(page.getByText("0 из 5 цветов на этой неделе")).toBeVisible();
  await expect(page.getByText("5 из 5 цветов на этой неделе")).toBeVisible();
  await expect(page.getByText("фиолетовый").first()).toBeVisible();
});

test("чип «как обычно» повторяет одним нажатием", async ({ page }) => {
  await page.goto("/e2e/ideas-plate?screen=composer");
  const chip = page.getByTestId("usual-meal-chip");
  await expect(chip).toHaveText("Обычно в 13:00: борщ. Повторить");
  await expect(chip).toHaveCount(1);
  await chip.click();
  await expect(chip).toBeVisible();
});
