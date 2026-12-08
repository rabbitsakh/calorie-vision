import { writeFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { encode } from "next-auth/jwt";
import { autoWearLabel } from "../src/lib/mascot-outfits";
import { MASCOT_SKINS } from "../src/lib/mascot-skin";
import { autoSkinForDateKey } from "../src/lib/wardrobe-eligibility";
import { withTestPrisma } from "./iphone-seed";
import { SESSION_COOKIE } from "./iphone-user";
import { readTestDatabaseUrl } from "./test-database";

const hasTestDatabase = Boolean(readTestDatabaseUrl());
const EMAIL = "wardrobe-situation-e2e@calorie-vision.test";

test.use({ viewport: { width: 390, height: 844 }, timezoneId: "Europe/Moscow" });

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

function seasonAutoLabel(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const today = `${map.year}-${map.month}-${map.day}`;
  return autoWearLabel(null, MASCOT_SKINS[autoSkinForDateKey(today)].label);
}

async function signIn(page: Page) {
  const secret = process.env.NEXTAUTH_SECRET?.trim();
  test.skip(!secret, "Нет NEXTAUTH_SECRET");
  const user = await withTestPrisma(async (prisma) => {
    const row = await prisma.user.upsert({
      where: { email: EMAIL },
      create: {
        email: EMAIL,
        name: "Ситуация E2E",
        timezone: "Europe/Moscow",
        uiPrefsJson: { wardrobe: { equipped: "auto", earned: {} } },
      },
      update: {
        name: "Ситуация E2E",
        timezone: "Europe/Moscow",
        uiPrefsJson: { wardrobe: { equipped: "auto", earned: {} } },
      },
    });
    await prisma.userBadge.upsert({
      where: { userId_badgeKey: { userId: row.id, badgeKey: "streak_7" } },
      create: { userId: row.id, badgeKey: "streak_7" },
      update: {},
    });
    await prisma.userBadge.deleteMany({
      where: { userId: row.id, badgeKey: { not: "streak_7" } },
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
}

async function saveSharePreview(page: Page, path: string) {
  const bytes = await page.locator("#share-outfit-preview").evaluate(async (node) => {
    const src = (node as HTMLImageElement).src;
    const response = await fetch(src);
    return Array.from(new Uint8Array(await response.arrayBuffer()));
  });
  writeFileSync(path, Buffer.from(bytes));
}

async function showSharePreview(page: Page) {
  await page.evaluate(() => {
    const proto = HTMLCanvasElement.prototype;
    const original = proto.toBlob;
    proto.toBlob = function (callback, type, quality) {
      const preview = document.getElementById("share-outfit-preview") ?? document.createElement("img");
      preview.id = "share-outfit-preview";
      preview.setAttribute("alt", "Открытка наряда");
      if (preview instanceof HTMLImageElement) {
        preview.src = this.toDataURL("image/png");
        preview.style.cssText =
          "position:fixed;inset:0;z-index:80;width:100%;height:100%;object-fit:contain;background:Canvas";
      }
      document.body.appendChild(preview);
      return original.call(this, callback, type, quality);
    };
  });
}

test.describe("наряд по ситуации", () => {
  test.skip(!hasTestDatabase, "Нет CV_TEST_DATABASE_URL — сценарий только с тестовой MySQL");

  test("в 23:00 Соня на дневнике, обычный её снимает", async ({ page }) => {
    await signIn(page);
    await page.clock.install({ time: new Date("2026-06-15T23:00:00+03:00") });
    await page.goto("/ration");
    const mascot = page.locator("img.mascot-art-img").first();
    await expect(mascot).toHaveAttribute("src", /\/mascot\/art\/pajama\/stage-fit\d\/idle\.webp/, {
      timeout: 20_000,
    });

    await page.goto("/wardrobe");
    const auto = page.getByRole("button", { name: /Авто · сейчас Соня/ });
    await expect(auto).toBeVisible();
    await expect(auto).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".cv-wardrobe-name")).toHaveText("Авто · сейчас Соня");
    await page.screenshot({ path: "/tmp/idea1-auto-sonya-light.png" });

    await showSharePreview(page);
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Поделиться нарядом Соня" }).click();
    await expect(page.locator("#share-outfit-preview")).toBeVisible();
    expect((await download).suggestedFilename()).toBe("kalorinka-pajama.png");
    await saveSharePreview(page, "/tmp/idea1-card-light.png");
    await page.screenshot({ path: "/tmp/idea1-card-light-screen.png" });

    await page.locator("#share-outfit-preview").evaluate((node) => node.remove());
    await page.getByRole("button", { name: /^Обычный/ }).click();
    await expect(page.locator(".cv-wardrobe-name")).toHaveText("Обычный");
    await page.goto("/ration");
    const plain = page.locator("img.mascot-art-img").first();
    await expect(plain).toBeVisible({ timeout: 20_000 });
    await expect(plain).not.toHaveAttribute("src", /\/mascot\/art\/pajama\//);
  });

  test("ночная Соня в тёмной теме и открытка", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("cv-theme", "dark");
    });
    await signIn(page);
    await page.clock.install({ time: new Date("2026-06-15T23:00:00+03:00") });
    await page.goto("/wardrobe");
    await expect(page.getByRole("button", { name: /Авто · сейчас Соня/ })).toBeVisible();
    await page.screenshot({ path: "/tmp/idea1-auto-sonya-dark.png" });
    await showSharePreview(page);
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Поделиться нарядом Соня" }).click();
    await expect(page.locator("#share-outfit-preview")).toBeVisible();
    await download;
    await saveSharePreview(page, "/tmp/idea1-card-dark.png");
    await page.screenshot({ path: "/tmp/idea1-card-dark-screen.png" });
  });

  test("днём авто остаётся сезоном", async ({ page }) => {
    await signIn(page);
    await page.clock.install({ time: new Date("2026-12-01T14:00:00+03:00") });
    await page.goto("/wardrobe");
    const label = seasonAutoLabel();
    await expect(page.getByRole("button", { name: label })).toBeVisible();
    await expect(page.locator(".cv-wardrobe-name")).toHaveText(label);
    await expect(page.locator(".cv-wardrobe-name")).not.toContainText("сейчас");
    await page.screenshot({ path: "/tmp/idea1-auto-season-light.png" });
    await page.goto("/ration");
    const mascot = page.locator("img.mascot-art-img").first();
    await expect(mascot).toBeVisible({ timeout: 20_000 });
    await expect(mascot).not.toHaveAttribute("src", /\/mascot\/art\/pajama\//);
  });

  test("сезон в тёмной теме", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("cv-theme", "dark");
    });
    await signIn(page);
    await page.clock.install({ time: new Date("2026-12-01T14:00:00+03:00") });
    await page.goto("/wardrobe");
    const label = seasonAutoLabel();
    await expect(page.locator(".cv-wardrobe-name")).toHaveText(label);
    await page.screenshot({ path: "/tmp/idea1-auto-season-dark.png" });
  });
});
