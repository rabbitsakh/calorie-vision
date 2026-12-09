import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const shots = "/opt/cursor/artifacts";

test.use({ viewport: { width: 390, height: 844 } });

async function shot(page: Page, name: string) {
  mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: path.join(shots, `${name}.png`) });
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("cv_metrika_consent", "declined");
    localStorage.setItem("cv-onboarding-v1", "1");
  });
  await page.route("**/api/water**", async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as { ml?: number };
      await route.fulfill({
        json: { totalMl: 700 + (body.ml ?? 0), target: 2500, entry: { id: "w1" } },
      });
      return;
    }
    await route.fulfill({ json: { totalMl: 700, target: 2500 } });
  });
  await page.route("**/api/ui-prefs**", async (route) => {
    await route.fulfill({ json: {} });
  });
  await page.route("**/api/meals/quick-add**", async (route) => {
    await route.fulfill({ json: { yesterdayDate: "2026-11-30", yesterdayCount: 2 } });
  });
  await page.route("**/api/custom-foods**", async (route) => {
    await route.fulfill({
      json: { foods: [{ id: "oats", name: "Овсянка", calories: 280, useCount: 4 }] },
    });
  });
});

test("кольцо, вода, сундук и камера на первом экране", async ({ page }) => {
  await page.goto("/dev/redesign-d2-preview/");
  const ring = page.getByRole("img", { name: /Съедено 1\s*240 из 2\s*100 ккал, осталось 860/ });
  await expect(ring).toBeVisible();
  const water = page.locator("#water-tracker");
  const chest = page.locator("#chest-dock");
  await expect(water).toBeVisible();
  await expect(chest).toBeVisible();
  const place = await page.evaluate(() => {
    const waterEl = document.getElementById("water-tracker");
    const chestEl = document.getElementById("chest-dock");
    const lazy = (el: Element | null) => {
      let node = el?.parentElement ?? null;
      while (node) {
        if (node.className?.toString?.().includes("when-visible")) return true;
        node = node.parentElement;
      }
      return false;
    };
    return {
      waterTop: waterEl?.getBoundingClientRect().top ?? 9999,
      chestTop: chestEl?.getBoundingClientRect().top ?? 9999,
      waterLazy: lazy(waterEl ?? null),
      chestLazy: lazy(chestEl ?? null),
    };
  });
  expect(place.waterLazy).toBe(false);
  expect(place.chestLazy).toBe(false);
  expect(place.waterTop).toBeLessThan(844);
  expect(place.chestTop).toBeLessThan(844);

  await shot(page, "d2-home-light-top");
  const plus = water.getByRole("button", { name: "Добавить воду" });
  await expect(plus).toBeEnabled();
  await plus.click();
  await expect(water).toContainText(/0[,.]9 из /);

  await page.getByRole("button", { name: "Сфоткать еду" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("снимки состояний: перебор, пустой день, вода, сундук, тьма, меньше движения", async ({ page }) => {
  await page.goto("/dev/redesign-d2-preview/?scene=over");
  await expect(page.getByRole("img", { name: /сверх цели/ })).toBeVisible();
  await shot(page, "d2-hero-over-light");
  await page.evaluate(() => window.scrollTo(0, 420));
  await shot(page, "d2-home-light-mid");

  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/dev/redesign-d2-preview/?scene=over");
  await shot(page, "d2-hero-over-dark");
  await page.goto("/dev/redesign-d2-preview/");
  await shot(page, "d2-home-dark-top");
  await page.evaluate(() => window.scrollTo(0, 420));
  await shot(page, "d2-home-dark-mid");

  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/dev/redesign-d2-preview/?scene=empty");
  await expect(page.getByText("Пока пусто")).toBeVisible();
  await shot(page, "d2-empty-light");

  await page.goto("/dev/redesign-d2-preview/?scene=water");
  await expect(page.locator("#water-tracker")).toContainText("Норма выполнена");
  await shot(page, "d2-water-done-light");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/dev/redesign-d2-preview/?scene=water");
  await shot(page, "d2-water-done-dark");

  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/dev/redesign-d2-preview/?scene=chest");
  await expect(page.locator("#chest-dock")).toContainText("3 из 3");
  await shot(page, "d2-chest-ready-light");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/dev/redesign-d2-preview/?scene=chest");
  await shot(page, "d2-chest-ready-dark");

  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.goto("/dev/redesign-d2-preview/");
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
    return found.slice(0, 8);
  });
  expect(infinite).toEqual([]);
  await shot(page, "d2-reduced-motion");
});

test("таб-бар не перекрывает значок синхронизации", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem(
      "cv-outbox-v1",
      JSON.stringify([
        {
          id: "e2e-pending",
          queue: "water",
          createdAt: "2026-12-01T00:00:00.000Z",
          clientRequestId: "e2e-water",
          dependsOn: null,
          attempts: 0,
          lastError: "ждёт",
          nextAttemptAt: null,
          terminal: true,
          item: { ml: 200 },
        },
      ]),
    );
  });
  await page.goto("/collection/");
  const badge = page.locator("[data-sync-status]");
  await expect(badge).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Основные разделы" }).getByRole("link", { name: "Сегодня" })).toBeVisible();
  const overlap = await page.evaluate(() => {
    const badgeEl = document.querySelector("[data-sync-status]");
    const tabEl = document.querySelector(".mobile-tab-bar");
    if (!(badgeEl instanceof HTMLElement) || !(tabEl instanceof HTMLElement)) return "нет элементов";
    const badgeBox = badgeEl.getBoundingClientRect();
    const tabBox = tabEl.getBoundingClientRect();
    if (tabBox.height < 1 || badgeBox.height < 1) return "нулевая высота";
    const hits =
      badgeBox.y < tabBox.y + tabBox.height &&
      badgeBox.y + badgeBox.height > tabBox.y &&
      badgeBox.x < tabBox.x + tabBox.width &&
      badgeBox.x + badgeBox.width > tabBox.x;
    return hits ? "перекрытие" : "";
  });
  expect(overlap).toBe("");
});

test("крупный шрифт не даёт горизонтальный скролл", async ({ page }) => {
  await page.goto("/dev/redesign-d2-preview/");
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra).toBeLessThanOrEqual(8);
});
