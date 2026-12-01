import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";

test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("cv_metrika_consent", "declined");
    localStorage.setItem("cv-last-food-add-mode", "barcode");
  });
  await page.route("**/api/meals/quick-add", async (route) => {
    await route.fulfill({
      json: {
        suggestions: [
          {
            dishName: "Овсянка",
            calories: 280,
            protein: 10,
            fat: 6,
            carbs: 40,
            fiber: null,
            sugar: null,
            portionGrams: 250,
            mealType: "BREAKFAST",
            count: 4,
            lastEatenAt: "2026-11-30T08:00:00.000Z",
            why: "Ели 4 раз",
          },
        ],
        mealTypeLabel: "завтрак",
        yesterdayDate: "2026-11-30",
        yesterdayCount: 1,
        today: "2026-12-01",
      },
    });
  });
  await page.route("**/api/meals/copy", async (route) => {
    await route.fulfill({ json: { copied: 1, ids: ["copied-1"] } });
  });
  await page.route("**/api/meals", async (route) => {
    if (route.request().method() === "POST") {
      await route.fulfill({ json: { entry: { id: "meal-1" }, entries: [{ id: "meal-1" }] } });
      return;
    }
    await route.fallback();
  });
  await page.route("**/api/meals/*", async (route) => {
    if (route.request().method() === "DELETE") {
      await route.fulfill({ json: { ok: true } });
      return;
    }
    await route.fallback();
  });
  await page.route("**/api/account", async (route) => {
    await route.fulfill({ json: { allergens: [] } });
  });
  await page.route("**/api/recognition/settings", async (route) => {
    await route.fulfill({ json: { lowConfidenceThreshold: 0.55 } });
  });
  await page.route("**/api/ui-prefs", async (route) => {
    await route.fulfill({ json: { autoSaveConfident: false } });
  });
  await page.route("**/api/custom-foods", async (route) => {
    await route.fulfill({ json: { foods: [] } });
  });
  await page.route("**/api/day-templates", async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as {
        name?: string;
        meals?: unknown;
        scope?: string;
        mealType?: string | null;
      };
      await route.fulfill({
        json: {
          template: {
            id: "tpl-1",
            name: body.name ?? "Набор",
            meals: body.meals ?? [],
            scope: body.scope ?? "day",
            mealType: body.mealType ?? null,
            createdAt: "2026-12-01T00:00:00.000Z",
          },
        },
      });
      return;
    }
    await route.fulfill({ json: { templates: [] } });
  });
});

async function shot(page: import("@playwright/test").Page, name: string) {
  try {
    mkdirSync("/opt/cursor/artifacts", { recursive: true });
    await page.screenshot({ path: `/opt/cursor/artifacts/${name}.png`, fullPage: true });
  } catch {
    // снимок не должен ронять сценарий
  }
}

test("недавнее записывается за два тапа от Сегодня", async ({ page }) => {
  await page.goto("/e2e/wave-4?screen=mine");
  await expect(page.getByRole("heading", { name: "Сегодня" })).toBeVisible();
  await page.getByRole("button", { name: "Моё" }).click();
  await page.getByRole("button", { name: /^Овсянка/ }).click();
  await expect(page.getByTestId("logged-name")).toHaveText("записано");
  await shot(page, "wave4-mine-light");
});

test("высокая уверенность сохраняется без кнопки записи", async ({ page }) => {
  await page.goto("/e2e/wave-4?screen=autosave");
  await expect(page.getByText("Сохранено").or(page.getByText("Сохраняем"))).toBeVisible();
  await expect(page.getByRole("button", { name: "Записать в дневник" })).toHaveCount(0);
  await shot(page, "wave4-autosave-light");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/e2e/wave-4?screen=confirm");
  await expect(page.getByText("Сохранять сразу, если уверенность высокая")).toBeVisible();
  await shot(page, "wave4-confirm-dark");
});

test("повторить вчера можно отменить", async ({ page }) => {
  await page.goto("/e2e/wave-4?screen=yesterday");
  await page.getByRole("button", { name: /Повторить вчера/ }).click();
  await page.getByRole("button", { name: "Отменить" }).click();
  await expect(page.getByTestId("day-refresh")).toBeVisible();
});

test("завтрак сохраняется набором и вставляется", async ({ page }) => {
  const templates: unknown[] = [];
  await page.route("**/api/day-templates", async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as {
        name?: string;
        meals?: unknown[];
        scope?: string;
        mealType?: string | null;
      };
      const template = {
        id: "tpl-breakfast",
        name: body.name ?? "Завтрак",
        meals: body.meals ?? [],
        scope: body.scope ?? "day",
        mealType: body.mealType ?? null,
        createdAt: "2026-12-01T00:00:00.000Z",
      };
      templates.splice(0, templates.length, template);
      await route.fulfill({ json: { template } });
      return;
    }
    await route.fulfill({ json: { templates } });
  });
  await page.goto("/e2e/wave-4?screen=templates");
  await page.getByRole("button", { name: "Сохранить как набор" }).click();
  await expect(page.getByRole("button", { name: "Вставить" })).toBeVisible();
  await page.getByRole("button", { name: "Вставить" }).click();
  await expect(page.getByTestId("meal-set-inserted")).toBeVisible();
  await shot(page, "wave4-templates-light");
});

test("зал: вкладки и диплинк программ", async ({ page }) => {
  await page.goto("/e2e/wave-4?screen=hub");
  await page.getByTestId("hub-tab-history").click();
  await expect(page.getByTestId("hub-panel")).toHaveText(/История/);
  await page.getByTestId("hub-tab-programs").click();
  await expect(page.getByTestId("hub-panel")).toHaveText(/Программы/);
  await page.goto("/e2e/wave-4?screen=hub&tour=programs");
  await expect(page.getByTestId("hub-tab-programs")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("[data-tour='gym-programs']")).toBeVisible();
  await shot(page, "wave4-hub-light");
});

test("скрины светлой и тёмной темы", async ({ page }) => {
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/e2e/wave-4?screen=confirm");
    await expect(page.getByText("Сохранять сразу, если уверенность высокая")).toBeVisible();
    await shot(page, `wave4-confirm-${scheme}`);
    await page.goto("/e2e/wave-4?screen=text");
    await expect(page.getByLabel("Штрихкод")).toBeVisible();
    await shot(page, `wave4-text-${scheme}`);
    await page.goto("/e2e/wave-4?screen=add");
    await expect(page.getByRole("dialog", { name: "Добавить" }).getByRole("button", { name: "Моё" })).toBeVisible();
    await shot(page, `wave4-add-${scheme}`);
    await page.goto("/e2e/wave-4?screen=hub");
    await expect(page.getByTestId("hub-tab-today")).toBeVisible();
    await shot(page, `wave4-hub-${scheme}`);
    await page.goto("/e2e/wave-4?screen=rest");
    await expect(page.getByRole("button", { name: "Пропустить" })).toBeVisible();
    await shot(page, `wave4-rest-${scheme}`);
    await page.goto("/e2e/wave-4?screen=templates");
    await expect(page.getByRole("button", { name: "Сохранить как набор" })).toBeVisible();
    await shot(page, `wave4-templates-${scheme}`);
  }
});

test("тёмная тема: лист Моё и отдых", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/e2e/wave-4?screen=mine");
  await page.getByRole("button", { name: "Моё" }).click();
  await expect(page.getByTestId("my-food-sheet")).toBeVisible();
  await shot(page, "wave4-mine-dark");
  await page.goto("/e2e/wave-4?screen=rest");
  await expect(page.getByRole("button", { name: "−15" })).toBeVisible();
  await expect(page.getByRole("button", { name: "+15" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Пропустить" })).toBeVisible();
  await shot(page, "wave4-rest-dark");
  await page.goto("/e2e/wave-4?screen=text");
  await expect(page.getByLabel("Штрихкод")).toBeVisible();
  await shot(page, "wave4-text-dark");
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/e2e/wave-4?screen=add");
  await expect(page.getByText("недавний")).toBeVisible();
  await shot(page, "wave4-add-light");
});
