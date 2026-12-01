import { expect, test } from "@playwright/test";

test.describe("Волна 3: знакомство и закрытие дня", () => {
  test("новый пользователь: цель, параметры, пропуск, Сегодня без оверлея", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dev/wave-3-preview/");
    const dialog = page.getByRole("dialog", { name: "Какая цель?" });
    await expect(dialog).toBeVisible();
    await page.getByRole("button", { name: "Дальше" }).click();
    await expect(page.getByRole("heading", { name: "Параметры и норма" })).toBeVisible();
    await page.getByRole("button", { name: "Пропустить" }).click();
    await expect(page.getByRole("dialog", { name: "Параметры и норма" })).toHaveCount(0);
    const cookies = page.getByRole("button", { name: "Нет" });
    if (await cookies.isVisible()) await cookies.click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Сегодня" })).toBeVisible();
    await expect(page.getByText("Сфотографируй любую тарелку")).toBeVisible();
    await expect(page.getByRole("button", { name: "Овсянка" })).toBeVisible();
    await expect(page.getByTestId("push-offer-card")).toBeVisible();
    await expect(page.getByTestId("streak-shield")).toHaveText("Запас на неделю: 1");
  });

  test("лист «Закрыть день»: настроение и закрытие", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("cv-onboarding-v1", "1");
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dev/wave-3-preview/?done=1");
    await page.getByTestId("close-day-open").click();
    const sheet = page.getByTestId("close-day-sheet");
    await expect(sheet).toBeVisible();
    await sheet.getByRole("button", { name: "Нормально" }).click();
    await expect(sheet.getByText("День закрыт")).toBeVisible();
    await sheet.getByRole("button", { name: "Готово" }).click();
    await expect(sheet).toBeHidden();
  });
});
