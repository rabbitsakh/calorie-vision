import { expect, test, type Page } from "@playwright/test";

async function numberOffsets(page: Page) {
  return page.evaluate(() => {
    const card = document.querySelector("[data-testid='day-card']");
    const eaten = document.querySelector("[data-testid='day-card-eaten']");
    const goal = document.querySelector("[data-testid='day-card-goal']");
    if (!(card instanceof HTMLElement) || !(eaten instanceof HTMLElement) || !(goal instanceof HTMLElement)) {
      return null;
    }
    const box = card.getBoundingClientRect();
    const eatenBox = eaten.getBoundingClientRect();
    const goalBox = goal.getBoundingClientRect();
    return {
      eatenTop: Math.round(eatenBox.top - box.top),
      eatenLeft: Math.round(eatenBox.left - box.left),
      goalTop: Math.round(goalBox.top - box.top),
      goalLeft: Math.round(goalBox.left - box.left),
    };
  });
}

test.describe("Сегодня: три зоны и движение", () => {
  test("reduced-motion гасит бесконечные анимации на главной", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const infinite = await page.evaluate(() => {
      const found: string[] = [];
      const nodes = [document.documentElement, document.body, ...document.querySelectorAll("*")];
      for (const el of nodes) {
        const styles = [getComputedStyle(el), getComputedStyle(el, "::before"), getComputedStyle(el, "::after")];
        for (const style of styles) {
          if (style.animationIterationCount.split(",").some((part) => part.trim() === "infinite")) {
            found.push((el as Element).className?.toString?.() || el.tagName);
            break;
          }
        }
      }
      return found.slice(0, 6);
    });
    expect(infinite).toEqual([]);
  });

  test("карточка дня и начало дневника видны без прокрутки", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dev/today-zones-preview/");
    const card = page.getByTestId("day-card");
    const diary = page.getByRole("region", { name: "Дневник" });
    await expect(card).toBeVisible();
    await expect(diary).toBeVisible();
    const diaryBox = await diary.boundingBox();
    expect(diaryBox).not.toBeNull();
    expect(diaryBox!.y + 24).toBeLessThan(844);
    expect(await page.locator("details").count()).toBe(0);
  });

  test("листание дня не двигает числа", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dev/today-zones-preview/");
    const today = await numberOffsets(page);
    await page.goto("/dev/today-zones-preview/?day=past");
    const past = await numberOffsets(page);
    expect(today).not.toBeNull();
    expect(past).toEqual(today);
    await expect(page.getByText("Итог")).toBeVisible();
    await expect(page.getByRole("button", { name: "Записать обед" })).toHaveCount(0);
  });

  test("лист прогресса закрывается Escape и свайпом, фокус возвращается", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dev/today-zones-preview/");
    const opener = page.getByTestId("day-progress-open");
    await opener.click();
    const dialog = page.getByRole("dialog", { name: "Прогресс дня" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Квесты" })).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Покупки" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();

    await opener.click();
    await expect(dialog).toBeVisible();
    const handle = dialog.getByRole("button", { name: "Закрыть лист" });
    const box = await handle.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.down();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + 140, { steps: 8 });
    await page.mouse.up();
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });
});
