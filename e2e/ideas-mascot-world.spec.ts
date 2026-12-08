import { expect, test } from "@playwright/test";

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

test("секрет без спойлера и подпись пухляша", async ({ page }) => {
  await page.goto("/wardrobe");
  await expect(page.getByRole("heading", { name: "Секреты" })).toBeVisible();
  const secrets = page.getByRole("button", { name: "Секретный наряд, не получен" });
  await expect(secrets).toHaveCount(3);
  await expect(page.getByTestId("mascot-growth")).toContainText("Пухляш");
  const body = await page.locator("body").innerText();
  expect(body).not.toContain("5:00");
  expect(body).not.toContain("Ранняя пташка");
  expect(body).not.toContain("съешь");
  await page.screenshot({ path: "/tmp/mascot-world-wardrobe-light.png", fullPage: true });
});

test("морской путь виден без коллекции", async ({ page }) => {
  await page.goto("/collection");
  await expect(page.getByTestId("sea-path")).toBeVisible();
  await expect(page.getByTestId("sea-path-next")).toContainText("Бухты");
  await expect(page.getByTestId("sea-path-stop-bay")).toHaveAttribute("data-reached", "0");
  await expect(page.getByTestId("sea-path-stop-volcano")).toHaveAttribute("data-reached", "0");
  await page.screenshot({ path: "/tmp/mascot-world-path-light.png", fullPage: false });
});

test("гардероб и путь в тёмной теме", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("cv-theme", "dark");
  });
  await page.goto("/wardrobe");
  await expect(page.getByRole("heading", { name: "Сцены" })).toBeVisible();
  await page.screenshot({ path: "/tmp/mascot-world-wardrobe-dark.png", fullPage: true });
  await page.goto("/collection");
  await expect(page.getByTestId("sea-path")).toBeVisible();
  await page.screenshot({ path: "/tmp/mascot-world-path-dark.png", fullPage: false });
});
