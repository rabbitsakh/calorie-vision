import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { moscowDateKey, prepareIphoneUser, seedReadyChest, withTestPrisma } from "./iphone-seed";
import { IPHONE_STORAGE_PATH } from "./iphone-user";

const hasTestDatabase = Boolean(process.env.CV_TEST_DATABASE_URL?.trim());
const shots = "/opt/cursor/artifacts/chests";

function contrastRatio(a: string, b: string): number {
  const parse = (input: string) => {
    const match = input.match(/rgba?\(([^)]+)\)/);
    if (!match) return [0, 0, 0];
    return match[1].split(",").slice(0, 3).map((part) => Number(part.trim()));
  };
  const channel = (value: number) => {
    const s = value / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const lum = (color: string) => {
    const [r, g, b] = parse(color);
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  };
  const left = lum(a);
  const right = lum(b);
  return (Math.max(left, right) + 0.05) / (Math.min(left, right) + 0.05);
}

async function paint(page: Page, selector: string) {
  return page.locator(selector).first().evaluate((el) => {
    const style = getComputedStyle(el);
    return { color: style.color, background: style.backgroundColor };
  });
}

test.describe("сундуки", () => {
  test.use({ viewport: { width: 390, height: 844 }, storageState: IPHONE_STORAGE_PATH });

  test("открыть сундук с плитки", async ({ page }) => {
    test.skip(!hasTestDatabase, "Нет CV_TEST_DATABASE_URL");
    test.setTimeout(120_000);
    const date = moscowDateKey();
    await withTestPrisma(async (prisma) => {
      const user = await prepareIphoneUser(prisma);
      await seedReadyChest(prisma, user.id);
    });
    await page.addInitScript(() => {
      localStorage.setItem("cv-onboarding-v1", "1");
      localStorage.setItem("water-onboarding-tip", "1");
      localStorage.setItem("pwa-install-wizard-dismissed", "1");
      localStorage.setItem("pwa-install-onboarding-seen", "1");
      localStorage.setItem("cv-gym-tour-v1", "done");
      sessionStorage.setItem("cv-gym-tour-v1", "done");
      localStorage.setItem("cv_metrika_consent", "declined");
      sessionStorage.setItem("cv-boot-splash-at", String(Date.now()));
    });
    await page.goto(`/ration?date=${date}`);
    const dock = page.locator("#chest-dock");
    await expect(dock).toBeVisible({ timeout: 30_000 });
    const summary = page.getByRole("button", { name: "Закрыть итог дня" });
    if (await summary.isVisible().catch(() => false)) await summary.click();
    const cookies = page.getByRole("button", { name: "Нет" });
    if (await cookies.isVisible().catch(() => false)) await cookies.click();
    await dock.click();
    const sheet = page.getByRole("dialog", { name: /Сундук твой/ });
    const open = sheet.getByRole("button", { name: "Открыть сундук" });
    const openPaint = await open.evaluate((el) => {
      const style = getComputedStyle(el);
      return { color: style.color, background: style.backgroundColor };
    });
    expect(contrastRatio(openPaint.color, openPaint.background)).toBeGreaterThanOrEqual(4.5);
    await open.click();
    const ceremony = page.getByRole("dialog", { name: "Открытие сундука" });
    await expect(ceremony).toBeVisible();
    await expect(ceremony.locator("img[src*='/chests/']").first()).toBeVisible();
    await ceremony.getByRole("button", { name: "Тапни, чтобы открыть" }).click();
    await expect(ceremony).toHaveAttribute("data-phase", "card", { timeout: 4_000 });
    const claim = ceremony.getByRole("button", { name: "Забрать" });
    await expect(claim).toBeVisible();
    const wear = ceremony.getByRole("button", { name: "Надеть" });
    if (await wear.count()) {
      await wear.click();
      await expect(ceremony.getByRole("button", { name: /Надето/ })).toBeVisible();
    }
    await claim.click();
    await expect(ceremony).toBeHidden();
    await expect(dock).toBeFocused();
    await expect(page).toHaveURL(new RegExp(`/ration\\?date=${date}`));
  });

  test("хватит сразу показывает карточку", async ({ page }) => {
    await page.goto("/dev/chests-preview/?rarity=rare&phase=idle&motion=full&kind=sticker");
    const ceremony = page.getByRole("dialog", { name: "Открытие сундука" });
    await expect(ceremony).toBeVisible();
    await ceremony.getByRole("button", { name: "Хватит, покажи подарок" }).click();
    await expect(ceremony).toHaveAttribute("data-phase", "card");
    await expect(ceremony.getByRole("button", { name: "Забрать" })).toBeVisible();
    await expect(ceremony.getByRole("button", { name: /Надеть|Надето/ })).toBeVisible();
  });

  test("reduced motion без тапа и без частиц", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/dev/chests-preview/?rarity=epic&motion=reduce&kind=sticker");
    const ceremony = page.getByRole("dialog", { name: "Открытие сундука" });
    await expect(ceremony).toHaveAttribute("data-phase", "card", { timeout: 1_000 });
    await expect(page.locator(".cv-chest-particle")).toHaveCount(0);
  });

  test("дубликат: только забрать и листики", async ({ page }) => {
    await page.goto("/dev/chests-preview/?rarity=common&phase=card&kind=dust");
    const ceremony = page.getByRole("dialog", { name: "Открытие сундука" });
    await expect(ceremony.locator("h2")).toHaveText("+3 листика");
    await expect(ceremony.getByRole("button", { name: "Забрать" })).toBeVisible();
    await expect(ceremony.getByRole("button", { name: "Надеть" })).toHaveCount(0);
  });

  test("звук и вибрация переключаются отдельно", async ({ page }) => {
    await page.goto("/dev/chests-preview/?rarity=gold&phase=idle&kind=sticker");
    const sound = page.getByRole("button", { name: "Звук сундука" });
    const vibration = page.getByRole("button", { name: "Вибрация сундука" });
    await expect(sound).toHaveAttribute("aria-pressed", "true");
    const before = await page.evaluate(() => localStorage.getItem("chestVibration"));
    await sound.click();
    await expect(sound).toHaveAttribute("aria-pressed", "false");
    expect(await page.evaluate(() => localStorage.getItem("chestSound"))).toBe("0");
    expect(await page.evaluate(() => localStorage.getItem("chestVibration"))).toBe(before);
    if (await vibration.count()) {
      await expect(vibration).toHaveAttribute("aria-pressed", "true");
      await vibration.click();
      await expect(vibration).toHaveAttribute("aria-pressed", "false");
      expect(await page.evaluate(() => localStorage.getItem("chestVibration"))).toBe("0");
      expect(await page.evaluate(() => localStorage.getItem("chestSound"))).toBe("0");
    }
  });

  test("коллекция рисует предметы и силуэты", async ({ page }) => {
    await page.goto("/dev/collection-preview/?mode=silhouettes");
    const owned = page.locator("img[src*='/chests/items/']").first();
    const locked = page.locator("img[src*='/chests/badges/locked-']").first();
    await expect(owned).toBeVisible();
    await expect(locked).toBeVisible();
    await expect(page.getByText("Обычный").first()).toBeVisible();
    const size = await owned.evaluate((el) => ({
      w: el.getAttribute("width"),
      h: el.getAttribute("height"),
    }));
    expect(Number(size.w)).toBeGreaterThan(0);
    expect(Number(size.h)).toBeGreaterThan(0);
  });

  test("контраст кнопок карточки и пилюли", async ({ page }) => {
    await page.goto("/dev/chests-preview/?rarity=rare&phase=card&kind=sticker&theme=light");
    const wear = await paint(page, ".cv-chest-wear");
    const claim = await paint(page, ".cv-chest-claim");
    expect(contrastRatio(wear.color, wear.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(claim.color, claim.background)).toBeGreaterThanOrEqual(4.5);
    await page.goto("/dev/chests-preview/?view=dock&filled=3&rarity=rare&theme=light");
    const pill = await paint(page, ".cv-chest-open-pill");
    expect(contrastRatio(pill.color, pill.background)).toBeGreaterThanOrEqual(4.5);
  });

  test("скрины фаз и дока", async ({ page }) => {
    test.setTimeout(120_000);
    mkdirSync(shots, { recursive: true });
    for (const theme of ["light", "dark"] as const) {
      for (const filled of [0, 1, 2, 3]) {
        await page.goto(`/dev/chests-preview/?view=dock&filled=${filled}&rarity=rare&theme=${theme}`);
        await expect(page.locator("#chest-dock")).toBeVisible();
        await page.screenshot({ path: path.join(shots, `dock-${filled}-${theme}.png`) });
      }
      for (const rarity of ["common", "rare", "epic", "gold"]) {
        for (const phase of ["glow", "card"]) {
          await page.goto(`/dev/chests-preview/?rarity=${rarity}&phase=${phase}&motion=full&kind=${phase === "card" && rarity === "common" ? "dust" : "sticker"}&theme=${theme}`);
          await expect(page.getByRole("dialog", { name: "Открытие сундука" })).toHaveAttribute("data-phase", phase);
          await page.screenshot({ path: path.join(shots, `${phase}-${rarity}-${theme}.png`) });
        }
      }
      await page.goto(`/dev/collection-preview/?mode=silhouettes`);
      if (theme === "dark") await page.emulateMedia({ colorScheme: "dark" });
      await page.screenshot({ path: path.join(shots, `collection-${theme}.png`), fullPage: true });
      await page.emulateMedia({ colorScheme: "light" });
    }
  });
});
