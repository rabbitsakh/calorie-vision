import { expect, test } from "@playwright/test";
import { encode } from "next-auth/jwt";
import { withTestPrisma } from "./iphone-seed";
import { SESSION_COOKIE } from "./iphone-user";
import { readTestDatabaseUrl } from "./test-database";

const hasTestDatabase = Boolean(readTestDatabaseUrl());
const WARDROBE_EMAIL = "wardrobe-e2e@calorie-vision.test";

test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("cv_metrika_consent", "declined");
    localStorage.setItem("cv-onboarding-v1", "1");
    localStorage.setItem("water-onboarding-tip", "1");
    localStorage.setItem("pwa-install-wizard-dismissed", "1");
    localStorage.setItem("pwa-install-onboarding-seen", "1");
    localStorage.setItem("cv-gym-tour-v1", "done");
    sessionStorage.setItem("cv-gym-tour-v1", "done");
    sessionStorage.setItem("cv-boot-splash-at", String(Date.now()));
  });
});

test("гость видит витрину и вход", async ({ page }) => {
  await page.goto("/wardrobe");
  await expect(page.getByRole("heading", { name: "Гардероб" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Войти, чтобы собирать" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Спортсмен, не получен/ })).toBeVisible();
  await expect(page.getByText("Наряды не продаются")).toBeVisible();
  await page.screenshot({ path: "/tmp/wardrobe-light-390.png", fullPage: true });
});

test("витрина в тёмной теме", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("cv-theme", "dark");
  });
  await page.goto("/wardrobe");
  await expect(page.getByRole("button", { name: /Лыжник, не получен/ })).toBeVisible();
  await page.screenshot({ path: "/tmp/wardrobe-dark-390.png", fullPage: true });
});

test.describe("надетый наряд", () => {
  test.skip(!hasTestDatabase, "Нет CV_TEST_DATABASE_URL — сценарий только с тестовой MySQL");

  test.beforeEach(async ({ page }) => {
    const secret = process.env.NEXTAUTH_SECRET?.trim();
    test.skip(!secret, "Нет NEXTAUTH_SECRET");
    const user = await withTestPrisma(async (prisma) => {
      const row = await prisma.user.upsert({
        where: { email: WARDROBE_EMAIL },
        create: {
          email: WARDROBE_EMAIL,
          name: "Гардероб E2E",
          timezone: "Europe/Moscow",
        },
        update: { name: "Гардероб E2E", timezone: "Europe/Moscow", uiPrefsJson: {} },
      });
      await prisma.userBadge.upsert({
        where: { userId_badgeKey: { userId: row.id, badgeKey: "gym_first" } },
        create: { userId: row.id, badgeKey: "gym_first" },
        update: {},
      });
      await prisma.userRewardSeen.deleteMany({
        where: { userId: row.id, rewardKey: { startsWith: "outfit:" } },
      });
      return row;
    });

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

  test("значок открывает Спортсмена, чужой наряд не надевается", async ({ page }) => {
    await page.goto("/wardrobe");
    const sport = page.getByRole("button", { name: /Спортсмен, получен, надеть/ });
    await expect(sport).toBeVisible();
    const auto = page.getByRole("button", { name: /^Авто/ });
    await expect(auto).toHaveAttribute("aria-pressed", "true");

    const denied = await page.request.put("/api/wardrobe", { data: { equipped: "hero" } });
    expect(denied.status()).toBe(403);
    const body = (await denied.json()) as { error?: string };
    expect(body.error).toMatch(/не получен/);
    await expect(auto).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".cv-wardrobe-name")).not.toHaveText("Супергерой");

    await sport.click();
    await page.getByRole("button", { name: "Надеть", exact: true }).click();
    await expect(page.locator(".cv-wardrobe-name")).toHaveText("Спортсмен");
    await expect(page.getByText("На вас").first()).toBeVisible();

    await page.goto("/ration");
    const mascot = page.locator("img.mascot-art-img").first();
    await expect(mascot).toHaveAttribute("src", /\/mascot\/art\/sport\/stage-fit\d\/idle\.webp/, {
      timeout: 20_000,
    });
    await page.reload();
    await expect(page.locator("img.mascot-art-img").first()).toHaveAttribute(
      "src",
      /\/mascot\/art\/sport\/stage-fit\d\/idle\.webp/,
    );

    await page.goto("/wardrobe");
    await page.getByRole("button", { name: /^Авто/ }).click();
    await expect(page.locator(".cv-wardrobe-name")).toContainText("Авто");
    await page.goto("/ration");
    const back = page.locator("img.mascot-art-img").first();
    await expect(back).toHaveAttribute("src", /\/mascot\/art\//);
    await expect(back).not.toHaveAttribute("src", /\/mascot\/art\/sport\//);
  });
});
