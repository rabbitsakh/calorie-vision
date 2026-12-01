import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { compositeOver, contrastRatio } from "../src/lib/contrast";
import { THEME_COLOR_DARK, THEME_COLOR_LIGHT } from "../src/lib/ui-prefs";

const shots = path.join(process.cwd(), "test-results", "redesign-d1");

const routes = [
  ["/dev/today-zones-preview/", "today"],
  ["/dev/today-hero-preview/", "hero"],
  ["/dev/hybrid-preview/", "hybrid"],
  ["/dev/narrow-layout/", "diary"],
  ["/try", "try"],
  ["/dev/gym-home-preview/", "gym"],
  ["/dev/collection-preview/", "collection"],
] as const;

test.use({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
});

async function shot(page: Page, name: string) {
  mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: path.join(shots, `${name}.png`) });
}

async function cssVar(page: Page, name: string) {
  return page.evaluate((token) => getComputedStyle(document.documentElement).getPropertyValue(token).trim(), name);
}

/** Сборка сжимает 420ms в .42s и 0ms в 0s. Сравниваем длительность, не строку. */
function durationMs(value: string): number {
  const match = value.trim().match(/^(-?[\d.]+)(ms|s)$/);
  if (!match) throw new Error(`не длительность: ${value}`);
  const amount = Number(match[1]);
  return match[2] === "ms" ? amount : amount * 1000;
}

test.describe("Редизайн D1: токены и контраст", () => {
  for (const theme of ["light", "dark"] as const) {
    test(`экран ${theme} держит фон и контраст героя`, async ({ page }) => {
      await page.addInitScript((value) => localStorage.setItem("cv-theme", value), theme);
      await page.emulateMedia({ colorScheme: theme === "dark" ? "light" : "dark" });
      const expected = theme === "dark" ? THEME_COLOR_DARK : THEME_COLOR_LIGHT;
      for (const [route, name] of routes) {
        await page.goto(route);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        expect(await cssVar(page, "--background")).toBe(expected);
        if (route !== "/try") await expect(page.locator("body")).toBeVisible();
        await shot(page, `${name}-${theme}`);
      }

      const heroTo = await cssVar(page, "--hero-to");
      const onHero = await cssVar(page, "--on-hero");
      const scrim = await cssVar(page, "--hero-scrim");
      const ratio = contrastRatio(onHero, heroTo);
      if (theme === "light") {
        expect(ratio).toBeGreaterThanOrEqual(3.8);
        expect(ratio).toBeLessThanOrEqual(4.1);
      } else {
        expect(ratio).toBeGreaterThanOrEqual(3.8);
      }
      expect(contrastRatio(onHero, compositeOver(heroTo, scrim))).toBeGreaterThanOrEqual(4.5);

      const motion = await cssVar(page, "--motion-slow");
      expect(Math.round(durationMs(motion))).toBe(420);
    });
  }

  test("уменьшение движения гасит новые длительности", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript(() => localStorage.setItem("cv-reduce-motion", "1"));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dev/today-zones-preview/");
    await expect(page.locator("html")).toHaveClass(/reduce-motion/);
    const durations = await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      return {
        slow: style.getPropertyValue("--motion-slow").trim(),
        ring: style.getPropertyValue("--motion-ring").trim(),
        press: style.getPropertyValue("--motion-press").trim(),
        motion: style.getPropertyValue("--motion").trim(),
      };
    });
    expect({
      slow: durationMs(durations.slow),
      ring: durationMs(durations.ring),
      press: durationMs(durations.press),
      motion: durationMs(durations.motion),
    }).toEqual({ slow: 0, ring: 0, press: 0, motion: 0 });
    await shot(page, "today-reduced-motion");
  });
});
