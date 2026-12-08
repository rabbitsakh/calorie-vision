import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("cv_metrika_consent", "declined");
    localStorage.setItem("cv-onboarding-v1", "1");
  });
});

test("в «Я» включил без цифр: в кольце слово, по тапу число, выключил — как было", async ({ page }) => {
  await page.goto("/e2e/ideas-calm?screen=ring&hide=0&theme=light");
  const ring = page.getByTestId("day-card-ring-value");
  const eaten = page.getByTestId("day-card-eaten");
  await expect(eaten).toContainText(/1\s*234/);
  await expect(ring).not.toHaveText("мало");
  await page.getByTestId("hide-numbers-toggle").check();
  await expect(ring).toHaveText("мало");
  await expect(page.getByTestId("day-card")).not.toContainText("1234");
  await ring.click();
  await expect(eaten).toContainText(/1\s*234/);
  await page.getByTestId("hide-numbers-toggle").uncheck();
  await expect(ring).not.toHaveText("мало");
  await expect(eaten).toContainText(/1\s*234/);
});

test("старый пользователь видит зал, новичок — кнопку «Показать»", async ({ page }) => {
  await page.goto("/e2e/ideas-calm?screen=nav&theme=light");
  await expect(page.getByRole("link", { name: "Зал" })).toBeVisible();
  await page.goto("/e2e/ideas-calm?screen=nav&newbie=1&theme=light");
  await expect(page.getByRole("link", { name: "Зал" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Показать зал" })).toBeVisible();
  await expect(page.getByText("Откроется после первой записи")).toBeVisible();
});

test("истории недели листаются кнопками и клавиатурой", async ({ page }) => {
  await page.goto("/e2e/ideas-calm?screen=stories&hide=1&theme=dark");
  const dialog = page.getByRole("dialog", { name: "История недели" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("мало")).toBeVisible();
  await dialog.getByText("мало").click();
  await expect(dialog.getByText(/1\s?840/)).toBeVisible();
  await page.getByTestId("week-story-next").click();
  await expect(dialog.getByText("Серия")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(dialog.getByText("Вода")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(dialog.getByText("Дождевик")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(dialog.getByText("Дождевик")).toBeVisible();
  await expect(dialog.getByText(/из 5 цветов/)).toHaveCount(0);
  await page.keyboard.press("Escape");
});

test("кнопка истории на карточке недели открывает слайды", async ({ page }) => {
  await page.goto("/e2e/ideas-calm?screen=report&theme=light");
  await page.getByTestId("week-story-open").click();
  await expect(page.getByRole("dialog", { name: "История недели" })).toBeVisible();
  await page.getByTestId("week-story-next").click();
  await page.getByTestId("week-story-prev").click();
  await page.getByTestId("week-story-close").click();
  await expect(page.getByRole("dialog", { name: "История недели" })).toHaveCount(0);
});
