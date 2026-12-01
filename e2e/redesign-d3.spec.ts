import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const shots = path.join(process.cwd(), "test-results", "redesign-d3");

test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("cv_metrika_consent", "declined");
    localStorage.setItem("cv-onboarding-v1", "1");
  });
});

function days(count: number, calories: number, weights: Array<number | null>) {
  const end = new Date("2026-12-01T12:00:00Z");
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(end);
    date.setUTCDate(end.getUTCDate() - (count - 1 - index));
    const key = date.toISOString().slice(0, 10);
    return {
      date: key,
      calories,
      protein: 80,
      fat: 50,
      carbs: 180,
      weightKg: weights[index] ?? null,
    };
  });
}

async function mockStats(page: Page, weights: Array<number | null>) {
  await page.route("**/api/**", async (route) => {
    const url = route.request().url();
    if (url.includes("/api/stats")) {
      const period = new URL(url).searchParams.get("period");
      const count = period === "month" ? 30 : period === "quarter" ? 90 : 7;
      const series = count === 7 ? weights : weights.concat(Array(count - weights.length).fill(null));
      await route.fulfill({
        json: {
          period: period === "month" || period === "quarter" ? period : "week",
          days: days(count, count === 7 ? 1800 : 900, series.slice(0, count)),
          calorieTarget: 2100,
          proteinTarget: 120,
          avgProtein: 82,
          summary: {
            avgCalories: count === 7 ? 1800 : 900,
            totalMealDays: count,
            weightChangeKg: -1.7,
            firstWeightKg: 80,
            lastWeightKg: 78.3,
            daysWithWeight: weights.filter((value) => value != null).length,
          },
          hourlyCalories: Array(24).fill(0),
          topFoods: [],
          corridorAlert: null,
          weekOverWeek: null,
        },
      });
      return;
    }
    if (url.includes("/api/weekly-report")) {
      await route.fulfill({
        json: {
          weekLabel: "24–30 ноября",
          daysLogged: 6,
          avgCalories: 1780,
          avgWaterMl: 1900,
          calorieTarget: 1900,
          insights: ["Шесть дней с записями."],
          topFoods: [],
          closestToTarget: null,
          hardestDay: null,
        },
      });
      return;
    }
    if (url.includes("/api/streak")) {
      await route.fulfill({
        json: {
          streak: 3,
          longestStreak: 5,
          nextMilestone: 7,
          daysUntilNext: 4,
          last14: [],
          daysLoggedTotal: 12,
          freezeAvailable: true,
        },
      });
      return;
    }
    if (url.includes("/api/profile")) {
      await route.fulfill({ json: { targetWeightKg: 75, goal: "LOSE" } });
      return;
    }
    if (url.includes("/api/workouts")) {
      await route.fulfill({ json: { sessions: [] } });
      return;
    }
    if (url.includes("/api/badges")) {
      await route.fulfill({ json: { badges: [] } });
      return;
    }
    if (url.includes("/api/collection")) {
      await route.fulfill({ json: { sets: [] } });
      return;
    }
    if (url.includes("/api/weights")) {
      await route.fulfill({ json: { entries: [], currentWeightKg: 78.3, weightChangeKg: -1.7 } });
      return;
    }
    await route.fulfill({ json: {} });
  });
}

async function shot(page: Page, name: string) {
  mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: path.join(shots, `${name}.png`), fullPage: true });
}

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test("полоса недели открывает день, правка и удаление с отменой на месте", async ({ page }) => {
  await page.goto("/e2e/redesign-d3?screen=diary");
  await expect(page.getByTestId("selected-date")).toHaveText("2026-12-01");
  await page.getByRole("button", { name: /25$/ }).click();
  await expect(page.getByTestId("selected-date")).toHaveText("2026-11-25");
  await expect(page.getByRole("button", { name: /25, выбран/ })).toBeVisible();

  await page.getByRole("button", { name: "Редактировать" }).first().click();
  await expect(page.getByLabel("Порция, граммы")).toBeVisible();
  await page.getByRole("button", { name: "Отмена" }).click();

  await page.getByRole("button", { name: "Удалить" }).first().click();
  await expect(page.getByRole("button", { name: "Отменить" })).toBeVisible();
  await page.getByRole("button", { name: "Отменить" }).click();
  await expect(page.getByRole("heading", { name: "Овсянка с ягодами" })).toBeVisible();
  await noHorizontalScroll(page);
});

test("период на прогрессе меняет график, у графика есть текст", async ({ page }) => {
  await mockStats(page, [80, 79.5, 79.2, 79, 78.8, 78.5, 78.3]);
  await page.goto("/e2e/redesign-d3?screen=stats");
  await expect(page.getByRole("heading", { name: "Прогресс" })).toBeVisible();
  const calories = page.getByRole("img", { name: /Калории\. 7 точек/ });
  await expect(calories).toBeVisible();
  await page.getByRole("button", { name: "Таблица" }).first().click();
  await expect(page.getByRole("table").first()).toBeVisible();
  await page.getByRole("tab", { name: "30 дней" }).click();
  await expect(page.getByRole("img", { name: /Калории\. 30 точек/ })).toBeVisible();
  await expect(page.getByRole("img", { name: /Вес/ }).first()).toBeVisible();
  await noHorizontalScroll(page);
});

test("скрины дневника и прогресса", async ({ page }) => {
  for (const theme of ["light", "dark"] as const) {
    await page.addInitScript((value) => localStorage.setItem("cv-theme", value), theme);
    await page.emulateMedia({ colorScheme: theme });
    for (const screen of ["diary", "nophoto", "empty", "over"] as const) {
      await page.goto(`/e2e/redesign-d3?screen=${screen}`);
      await page.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
      await expect(page.locator("main")).toBeVisible();
      await shot(page, `${screen}-${theme}`);
    }
    await mockStats(page, [80, 79.5, 79.2, 79, 78.8, 78.5, 78.3]);
    await page.goto("/e2e/redesign-d3?screen=stats");
    await page.evaluate((value) => document.documentElement.setAttribute("data-theme", value), theme);
    await expect(page.getByRole("tab", { name: "7 дней" })).toBeVisible();
    await shot(page, `stats-week-${theme}`);
    await page.getByRole("tab", { name: "30 дней" }).click();
    await expect(page.getByRole("img", { name: /30 точек/ })).toBeVisible();
    await shot(page, `stats-month-${theme}`);
  }

  await mockStats(page, [80, null, null, null, null, null, 78.3]);
  await page.goto("/e2e/redesign-d3?screen=stats-few");
  await expect(page.getByText(/Мало данных|нет измерений/)).toBeVisible();
  await shot(page, "stats-few-light");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => localStorage.setItem("cv-reduce-motion", "1"));
  await page.goto("/e2e/redesign-d3?screen=diary");
  await expect(page.locator("html")).toHaveClass(/reduce-motion/);
  await shot(page, "diary-reduced-motion");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.addStyleTag({ content: "html { font-size: 22px !important; }" });
  await page.goto("/e2e/redesign-d3?screen=diary");
  await noHorizontalScroll(page);
  await shot(page, "diary-large-type");
});
