import { mkdirSync, existsSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { encode } from "next-auth/jwt";
import { withTestPrisma } from "./iphone-seed";
import { SESSION_COOKIE } from "./iphone-user";
import { readTestDatabaseUrl } from "./test-database";

const hasTestDatabase = Boolean(readTestDatabaseUrl());
const EMAIL = "shortcuts-e2e@calorie-vision.test";

test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("cv_metrika_consent", "declined");
    localStorage.setItem("cv-onboarding-v1", "1");
    localStorage.setItem("water-onboarding-tip", "1");
    localStorage.setItem("pwa-install-wizard-dismissed", "1");
    localStorage.setItem("pwa-install-onboarding-seen", "1");
    localStorage.setItem("cv-gym-tour-v1", "done");
    localStorage.setItem("cv-reveal-gym", "1");
    localStorage.setItem("cv-reveal-all", "1");
    sessionStorage.setItem("cv-gym-tour-v1", "done");
    sessionStorage.setItem("cv-boot-splash-at", String(Date.now()));
  });
});

async function shot(page: Page, name: string) {
  if (!existsSync("/opt/cursor/artifacts")) return;
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  await page.screenshot({ path: `/opt/cursor/artifacts/${name}.png` });
}

test("гость с ярлыка видит вход и действие не теряется", async ({ page }) => {
  await page.goto("/ration/?add=photo");
  await expect(page.getByRole("heading", { name: "Войдите, чтобы начать" })).toBeVisible();
  await expect(page).not.toHaveURL(/add=/);
  const photo = await page.evaluate(() => sessionStorage.getItem("cv-pending-deep-link-v1"));
  expect(photo).toContain("photo");

  await page.goto("/?add=water&ml=250");
  await expect(page).not.toHaveURL(/add=/);
  const water = await page.evaluate(() => sessionStorage.getItem("cv-pending-deep-link-v1"));
  expect(water).toContain("water");
  expect(water).toContain("250");
});

test.describe("ярлыки после входа", () => {
  test.skip(!hasTestDatabase, "Нет CV_TEST_DATABASE_URL — сценарий только с тестовой MySQL");

  test.beforeEach(async ({ page }) => {
    const secret = process.env.NEXTAUTH_SECRET?.trim();
    test.skip(!secret, "Нет NEXTAUTH_SECRET");
    const user = await withTestPrisma(async (prisma) =>
      prisma.user.upsert({
        where: { email: EMAIL },
        create: { email: EMAIL, name: "Ярлыки E2E", timezone: "Europe/Moscow" },
        update: { name: "Ярлыки E2E", timezone: "Europe/Moscow" },
      }),
    );
    const token = await encode({
      token: { sub: user.id, id: user.id, email: user.email, name: user.name },
      secret: secret!,
      maxAge: 60 * 60,
    });
    const base = new URL(process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000");
    await page.context().addCookies([
      {
        name: SESSION_COOKIE,
        value: token,
        domain: base.hostname,
        path: "/",
        expires: Math.floor(Date.now() / 1000) + 60 * 60,
        httpOnly: true,
        secure: false,
        sameSite: "Lax",
      },
    ]);
  });

  test("фото, старый meal и вода открываются, адрес чистится", async ({ page }) => {
    await page.goto("/ration/?add=photo");
    const addFood = page.getByRole("dialog", { name: "Добавить еду" });
    await expect(addFood).toBeVisible();
    // В пустом дневнике новичка та же подпись есть ещё и на карточке дня.
    await expect(addFood.getByRole("button", { name: "Сфотографировать" })).toBeVisible();
    await expect(page).not.toHaveURL(/add=/);
    await shot(page, "ideas5-photo-light");
    await page.keyboard.press("Escape");

    await page.goto("/ration/?meal=BREAKFAST");
    await expect(page.getByRole("dialog", { name: "Добавить еду" })).toBeVisible();
    await expect(page).not.toHaveURL(/meal=/);
    await page.keyboard.press("Escape");

    await page.goto("/?add=water&ml=250");
    await expect(page).toHaveURL(/\/ration/);
    await expect(page.getByRole("dialog", { name: "Вода сегодня" })).toBeVisible();
    await expect(page.getByRole("status").getByText("+250 мл")).toBeVisible();
    await expect(page.getByRole("button", { name: "Отменить" })).toBeVisible();
    await expect(page).not.toHaveURL(/add=/);
    await shot(page, "ideas5-water-light");
  });

  test("фото и вода в тёмной теме", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("cv-theme", "dark");
    });
    await page.goto("/ration/?add=photo");
    await expect(page.getByRole("dialog", { name: "Добавить еду" })).toBeVisible();
    await shot(page, "ideas5-photo-dark");
    await page.keyboard.press("Escape");
    await page.goto("/ration/?add=water&ml=180");
    await expect(page.getByRole("dialog", { name: "Вода сегодня" })).toBeVisible();
    await shot(page, "ideas5-water-dark");
  });

  test("старт тренировки открывает форму и не создаёт сессию", async ({ page }) => {
    const posts: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().includes("/api/workouts")) {
        posts.push(request.url());
      }
    });
    await page.goto("/workouts/?start=1");
    await expect(page.getByRole("heading", { name: "Новая тренировка" })).toBeVisible();
    await expect(page).not.toHaveURL(/start=/);
    expect(posts).toEqual([]);
    await shot(page, "ideas5-workout-light");
  });

  test("форма тренировки в тёмной теме", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("cv-theme", "dark");
    });
    await page.goto("/workouts/?start=1");
    await expect(page.getByRole("heading", { name: "Новая тренировка" })).toBeVisible();
    await shot(page, "ideas5-workout-dark");
  });
});
