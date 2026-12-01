import { expect, test, type Page } from "@playwright/test";
import { moscowDateKey, prepareIphoneUser, withTestPrisma } from "./iphone-seed";

const hasTestDatabase = Boolean(process.env.CV_TEST_DATABASE_URL?.trim());

test.describe("офлайн-очередь на iPhone", () => {
  test.skip(!hasTestDatabase, "Нет CV_TEST_DATABASE_URL — сценарий только с тестовой MySQL");

  test("еда, вода, вес и подход уходят по одной записи", async ({ page }) => {
    test.setTimeout(120_000);
    const date = moscowDateKey();
    await withTestPrisma(async (prisma) => {
      const user = await prepareIphoneUser(prisma);
      await prisma.mealEntry.deleteMany({
        where: { userId: user.id, date, dishName: "Офлайн гречка" },
      });
      await prisma.waterEntry.deleteMany({ where: { userId: user.id, date } });
      await prisma.weightEntry.deleteMany({ where: { userId: user.id, date } });
      await prisma.workoutSession.deleteMany({
        where: { userId: user.id, clientRequestId: "e2e-sess-offline01" },
      });
    });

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
    });

    await page.goto(`/ration?date=${date}`);
    await dismissDaySummary(page);
    await expect(page.getByRole("button", { name: "Сохранено" })).toBeVisible({ timeout: 30_000 });

    await page.context().setOffline(true);
    await page.evaluate((day) => {
      const createdAt = new Date().toISOString();
      localStorage.setItem(
        "cv-meal-draft-queue-v1",
        JSON.stringify([
          {
            id: "e2e-meal-1",
            kind: "failed-save",
            createdAt,
            selectedDate: day,
            body: {
              date: day,
              dishName: "Офлайн гречка",
              calories: 180,
              clientRequestId: "e2e-meal-offline01",
            },
          },
        ]),
      );
      localStorage.setItem(
        "cv-water-draft-queue-v1",
        JSON.stringify([
          {
            id: "e2e-water-1",
            kind: "failed-water",
            createdAt,
            selectedDate: day,
            ml: 250,
            clientRequestId: "e2e-water-off-001",
          },
        ]),
      );
      localStorage.setItem(
        "cv-weight-draft-queue-v1",
        JSON.stringify([
          {
            id: "e2e-weight-1",
            kind: "failed-weight",
            createdAt,
            date: day,
            weightKg: 72,
            measuredAt: createdAt,
            note: null,
            clientRequestId: "e2e-weight-off-01",
          },
        ]),
      );
      localStorage.setItem(
        "cv-workout-local-session-v1",
        JSON.stringify([
          {
            id: "local-sess-e2e1",
            createdAt,
            date: day,
            muscleKeys: ["chest"],
            progressRate: 0.05,
            note: null,
            exercises: [
              {
                id: "local-ex-e2e1",
                name: "Жим лёжа",
                kind: "strength",
                clientRequestId: "e2e-ex-offline-001",
              },
            ],
            clockStatus: "idle",
            startedAt: null,
            endedAt: null,
            pausedAt: null,
            pausedMs: 0,
            clientRequestId: "e2e-sess-offline01",
          },
        ]),
      );
      localStorage.setItem(
        "cv-workout-set-draft-queue-v1",
        JSON.stringify([
          {
            id: "e2e-set-1",
            kind: "failed-workout-set",
            createdAt,
            sessionId: "local-sess-e2e1",
            exerciseId: "local-ex-e2e1",
            body: { weightKg: 40, reps: 8, clientRequestId: "e2e-set-offline-001" },
          },
        ]),
      );
    }, date);

    await page.getByRole("button", { name: "Сохранено" }).click();
    const sendAll = page.getByRole("button", { name: "Отправить всё" });
    await expect(sendAll).toBeEnabled();
    await sendAll.click();
    await expect(sendAll).toBeEnabled();
    await page.context().setOffline(false);
    await expect(sendAll).toBeEnabled();
    await sendAll.click();

    await expect
      .poll(async () =>
        withTestPrisma(async (prisma) => {
          const user = await prisma.user.findUniqueOrThrow({
            where: { email: "e2e-iphone@calorie-vision.test" },
          });
          const [meals, water, weights, sessions, sets] = await Promise.all([
            prisma.mealEntry.count({
              where: { userId: user.id, clientRequestId: "e2e-meal-offline01" },
            }),
            prisma.waterEntry.count({
              where: { userId: user.id, clientRequestId: "e2e-water-off-001" },
            }),
            prisma.weightEntry.count({
              where: { userId: user.id, clientRequestId: "e2e-weight-off-01" },
            }),
            prisma.workoutSession.count({
              where: { userId: user.id, clientRequestId: "e2e-sess-offline01" },
            }),
            prisma.workoutSet.count({
              where: { clientRequestId: "e2e-set-offline-001" },
            }),
          ]);
          return { meals, water, weights, sessions, sets };
        }),
      )
      .toEqual({ meals: 1, water: 1, weights: 1, sessions: 1, sets: 1 });

    if (await sendAll.isEnabled()) await sendAll.click();
    await expect
      .poll(async () =>
        withTestPrisma(async (prisma) => {
          const user = await prisma.user.findUniqueOrThrow({
            where: { email: "e2e-iphone@calorie-vision.test" },
          });
          return prisma.mealEntry.count({
            where: { userId: user.id, clientRequestId: "e2e-meal-offline01" },
          });
        }),
      )
      .toBe(1);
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
