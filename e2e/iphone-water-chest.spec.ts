import { expect, test, type Page } from "@playwright/test";
import {
  clearIphoneWater,
  moscowDateKey,
  prepareIphoneUser,
  seedReadyChest,
  withTestPrisma,
} from "./iphone-seed";

const hasTestDatabase = Boolean(process.env.CV_TEST_DATABASE_URL?.trim());

test.describe("iPhone WebKit", () => {
  test.skip(!hasTestDatabase, "Нет CV_TEST_DATABASE_URL — сценарий только с тестовой MySQL");

  test.beforeEach(async ({ page }) => {
    // Бесконечная анимация «Забрать» иначе не даёт Playwright нажать кнопку.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript(() => {
      localStorage.setItem("cv-onboarding-v1", "1");
      localStorage.setItem("water-onboarding-tip", "1");
      localStorage.setItem("pwa-install-wizard-dismissed", "1");
      localStorage.setItem("pwa-install-onboarding-seen", "1");
      localStorage.setItem("cv-gym-tour-v1", "done");
      sessionStorage.setItem("cv-gym-tour-v1", "done");
      localStorage.setItem("cv_metrika_consent", "declined");
      sessionStorage.setItem("cv-boot-splash-at", String(Date.now()));
      const stamp = (timeZone: string, deltaDays: number) => {
        const when = new Date(Date.now() + deltaDays * 86_400_000);
        const parts = new Intl.DateTimeFormat("en-CA", {
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          timeZone,
        }).formatToParts(when);
        const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
        return `${map.year}-${map.month}-${map.day}`;
      };
      for (const zone of ["Europe/Moscow", "UTC"]) {
        for (const delta of [-1, 0, 1]) {
          localStorage.setItem(`summary-seen-${stamp(zone, delta)}`, "1");
        }
      }
    });
  });

  async function dismissDaySummary(page: Page) {
    const scrim = page.getByRole("button", { name: "Закрыть итог дня" });
    try {
      await scrim.waitFor({ state: "visible", timeout: 1_500 });
      await scrim.click();
      await expect(scrim).toBeHidden();
    } catch {
      // Сводка за день не всплыла.
    }
  }

  test("четыре стакана воды подряд без перезагрузки страницы", async ({ page, request }) => {
    test.setTimeout(120_000);
    const date = moscowDateKey();
    await withTestPrisma(async (prisma) => {
      const user = await prepareIphoneUser(prisma);
      await clearIphoneWater(prisma, user.id, date);
    });

    await page.goto(`/ration?date=${date}`);
    const water = page.locator("#water-tracker");
    await expect(water).toBeVisible({ timeout: 30_000 });
    await dismissDaySummary(page);
    await expect(water).toContainText(/0[,.]0? из |0 из /);

    await page.evaluate(() => {
      (window as unknown as { __cvStay?: number }).__cvStay = 1;
    });

    const glass = water.getByRole("button", { name: /\+0[,.]25\s*л/ });
    for (const shown of [/0[,.]2 из /, /0[,.]5 из /, /0[,.]7 из /, /1 из /]) {
      await glass.click();
      await expect(water).toContainText(shown);
    }

    await expect(glass).toBeEnabled();
    await expect(page).toHaveURL(new RegExp(`/ration\\?date=${date}`));
    const stayed = await page.evaluate(() => (window as unknown as { __cvStay?: number }).__cvStay);
    expect(stayed).toBe(1);

    const response = await request.get(`/api/water?date=${date}`);
    expect(response.ok()).toBeTruthy();
    const body = (await response.json()) as { totalMl: number; entries: unknown[] };
    expect(body.totalMl).toBe(1000);
    expect(body.entries).toHaveLength(4);
  });

  test("открыть сундук", async ({ page }) => {
    test.setTimeout(120_000);
    const date = moscowDateKey();
    await withTestPrisma(async (prisma) => {
      const user = await prepareIphoneUser(prisma);
      await seedReadyChest(prisma, user.id);
    });

    await page.goto(`/ration?date=${date}`);
    const dock = page.locator("#chest-dock");
    await expect(dock).toBeVisible({ timeout: 30_000 });
    await dismissDaySummary(page);
    await expect(dock).toContainText("3 из 3");
    await dock.click();

    const sheet = page.getByRole("dialog", { name: /Сундук твой/ });
    await sheet.getByRole("button", { name: "Открыть сундук" }).click();

    const ceremony = page.getByRole("dialog", { name: "Открытие сундука" });
    await expect(ceremony).toBeVisible();
    const skip = ceremony.getByRole("button", { name: "Хватит, покажи подарок" });
    const claim = ceremony.getByRole("button", { name: "Забрать" });
    // При reduced motion карточка появляется сама, кнопка «Хватит» уже скрыта.
    // Пока сцена играет, кнопка едет и Playwright не считает её стабильной:
    // обычный click ждёт до конца теста. force открывает карточку сразу.
    if (await skip.isVisible()) {
      await skip.click({ force: true, timeout: 5_000 }).catch(() => undefined);
    }
    await expect(claim).toBeVisible();
    await expect(ceremony.locator("h2")).not.toBeEmpty();
    await ceremony.getByRole("button", { name: "Забрать" }).click();
    await expect(ceremony).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`/ration\\?date=${date}`));
  });
});
