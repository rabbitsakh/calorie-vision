import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { THEME_COLOR_DARK, THEME_COLOR_LIGHT } from "../src/lib/ui-prefs";

const shots = path.join(process.cwd(), "test-results", "wave-2b");

async function shot(page: Page, name: string) {
  mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: path.join(shots, `${name}.png`), fullPage: true });
}

async function background(page: Page) {
  return page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--background").trim(),
  );
}

async function overflowX(page: Page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    return root.scrollWidth - root.clientWidth;
  });
}

test.describe("Волна 2b: тема, лист и крупный шрифт", () => {
  test("тёмная тема держится на светлой системе и не вспыхивает", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("cv-theme", "dark"));
    await page.emulateMedia({ colorScheme: "light" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dev/today-zones-preview/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    const boot = await page.locator("html").getAttribute("data-boot-bg");
    expect(boot === "" || boot === THEME_COLOR_DARK).toBe(true);
    expect(await background(page)).toBe(THEME_COLOR_DARK);
    await shot(page, "today-dark");
    for (const [route, name] of [
      ["/dev/today-hero-preview/", "hero-dark"],
      ["/dev/gym-home-preview/", "gym-dark"],
      ["/dev/gym-active-preview/", "gym-active-dark"],
      ["/dev/collection-preview/", "collection-board-dark"],
    ] as const) {
      await page.goto(route);
      expect(await background(page)).toBe(THEME_COLOR_DARK);
      await shot(page, name);
    }
  });

  test("светлая тема перекрывает тёмную систему", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("cv-theme", "light"));
    await page.emulateMedia({ colorScheme: "dark" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dev/today-zones-preview/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    expect(await background(page)).toBe(THEME_COLOR_LIGHT);
    await shot(page, "today-light");
    await page.goto("/dev/today-hero-preview/");
    await shot(page, "hero-light");
    await page.goto("/dev/gym-home-preview/");
    await shot(page, "gym-light");
  });

  test("системная тема следует за ОС", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("cv-theme", "system"));
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/dev/collection-preview/");
    expect(await background(page)).toBe(THEME_COLOR_DARK);
    await shot(page, "collection-dark");
  });

  test("меньше движения гасит бесконечные анимации", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("cv-reduce-motion", "1"));
    await page.goto("/");
    await expect(page.locator("html")).toHaveClass(/reduce-motion/);
    const infinite = await page.evaluate(() => {
      const found: string[] = [];
      for (const el of [document.documentElement, document.body, ...document.querySelectorAll("*")]) {
        const styles = [getComputedStyle(el), getComputedStyle(el, "::before"), getComputedStyle(el, "::after")];
        if (styles.some((style) => style.animationIterationCount.split(",").some((part) => part.trim() === "infinite"))) {
          found.push((el as Element).className?.toString?.() || el.tagName);
        }
      }
      return found.slice(0, 8);
    });
    expect(infinite).toEqual([]);
  });

  test("лист прогресса не отпускает Tab", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dev/today-zones-preview/");
    const opener = page.getByTestId("day-progress-open");
    await opener.click();
    const dialog = page.getByRole("dialog", { name: "Прогресс дня" });
    await expect(dialog).toBeVisible();
    for (let i = 0; i < 8; i += 1) await page.keyboard.press("Tab");
    const inside = await dialog.evaluate((node) => node.contains(document.activeElement));
    expect(inside).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test("крупный шрифт не раздувает ширину экранов", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      const apply = () => {
        if (document.documentElement) document.documentElement.style.fontSize = "200%";
      };
      document.addEventListener("DOMContentLoaded", apply);
    });
    const routes = [
      ["/dev/today-zones-preview/", "today-200"],
      ["/e2e/food-confirm/", "food-200"],
      ["/dev/gym-active-preview/", "gym-200"],
    ] as const;
    for (const [route, name] of routes) {
      await page.goto(route);
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "200%";
      });
      const extra = await overflowX(page);
      if (extra > 8) {
        const culprit = await page.evaluate(() => {
          const nodes = [...document.querySelectorAll("body *")];
          const wide = nodes
            .filter((el) => el instanceof HTMLElement && el.scrollWidth > el.clientWidth + 8)
            .slice(0, 6)
            .map((el) => `${el.tagName}.${(el as HTMLElement).className?.toString?.().slice(0, 80)} ${el.scrollWidth}`);
          return { page: document.documentElement.scrollWidth, wide };
        });
        throw new Error(`${name} overflow ${extra}: ${JSON.stringify(culprit)}`);
      }
      await shot(page, name);
    }
    await page.goto("/dev/chrome-preview/");
    await page.waitForFunction(() => {
      window.dispatchEvent(new Event("cv-open-water-quick"));
      return [...document.querySelectorAll("[role='dialog']")].some((el) =>
        (el.textContent || "").includes("Вода сегодня"),
      );
    });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    const water = page.getByRole("dialog", { name: "Вода сегодня" });
    await expect(water).toBeVisible();
    const waterBox = await water.boundingBox();
    expect(waterBox).not.toBeNull();
    expect(waterBox!.width).toBeLessThanOrEqual(398);
    await shot(page, "water-200");
  });
});
