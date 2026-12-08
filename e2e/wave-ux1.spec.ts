import { expect, test } from "@playwright/test";

const PRIVATE = ["/ration/", "/collection/", "/workouts/", "/login/", "/today/"];
const PUBLIC = ["/", "/try/", "/go/", "/privacy/"];

test.describe("robots экранов", () => {
  for (const path of PRIVATE) {
    test(`${path} закрыт от индекса`, async ({ page }) => {
      await page.goto(path);
      const content = await page.locator('meta[name="robots"]').first().getAttribute("content");
      expect(content ?? "").toMatch(/noindex/i);
      expect(content ?? "").toMatch(/nofollow/i);
    });
  }

  for (const path of PUBLIC) {
    test(`${path} остаётся в индексе`, async ({ page }) => {
      await page.goto(path);
      const content = await page.locator('meta[name="robots"]').first().getAttribute("content");
      expect(content ?? "").toMatch(/index/i);
      expect(content ?? "").not.toMatch(/noindex/i);
    });
  }
});

test("гость на коллекции видит витрину и не запрашивает свои данные", async ({ page }) => {
  const hits: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/collection")) hits.push(request.url());
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/collection/");
  await expect(page.getByText("Собирай наборы за дни с едой и залом")).toBeVisible();
  await expect(page.locator("section").getByRole("link", { name: "Войти" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Попробовать без входа" })).toBeVisible();
  expect(hits).toEqual([]);
});

test("cookie-плашка не перекрывает таб-бар и кнопку лендинга", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.removeItem("cv_metrika_consent"));
  await page.goto("/collection/");
  await expect(page.getByText("Собирай наборы за дни с едой и залом")).toBeVisible();
  const cookie = page.locator(".cookie-consent");
  const tab = page.locator(".mobile-tab-bar");
  await expect(cookie).toBeVisible();
  await expect(tab).toBeVisible();
  const cookieBox = await cookie.boundingBox();
  const tabBox = await tab.boundingBox();
  expect(cookieBox).toBeTruthy();
  expect(tabBox).toBeTruthy();
  expect(cookieBox!.y + cookieBox!.height).toBeLessThanOrEqual(tabBox!.y + 2);

  await page.goto("/");
  const cta = page.getByRole("link", { name: "Скачать в RuStore" }).first();
  await expect(cta).toBeVisible();
  const ctaBox = await cta.boundingBox();
  const landingCookie = await page.locator(".cookie-consent").boundingBox();
  expect(ctaBox).toBeTruthy();
  expect(landingCookie).toBeTruthy();
  const overlaps =
    ctaBox!.y < landingCookie!.y + landingCookie!.height &&
    ctaBox!.y + ctaBox!.height > landingCookie!.y &&
    ctaBox!.x < landingCookie!.x + landingCookie!.width &&
    ctaBox!.x + ctaBox!.width > landingCookie!.x;
  expect(overlaps).toBe(false);
});
