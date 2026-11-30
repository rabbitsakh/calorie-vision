/**
 * Интеграционные тесты обработчиков API на тестовой MySQL.
 * Запуск: CV_TEST_DATABASE_URL=mysql://...@127.0.0.1:3306/calorie_vision_test \
 *   npx tsx --test e2e/api-handlers.integration.test.ts
 * Без адреса тесты пропускаются. К проду не подключаются.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, before, describe, test } from "node:test";
import { NextRequest } from "next/server";
import type { PrismaClient } from "@prisma/client";
import { readTestDatabaseUrl } from "./test-database.ts";

process.env.FUNNEL_ANALYTICS = "off";
process.env.NEXTAUTH_URL ||= "http://127.0.0.1:3000";
process.env.NEXTAUTH_SECRET ||= "ci-secret-for-build";

const databaseUrl = readTestDatabaseUrl();

if (process.env.CI && !databaseUrl) {
  test("в CI обязательна тестовая MySQL", () => {
    assert.fail("Задайте CV_TEST_DATABASE_URL на 127.0.0.1, имя базы должно содержать test");
  });
} else if (!databaseUrl) {
  test("интеграционные тесты API пропущены без CV_TEST_DATABASE_URL", { skip: true }, () => {});
} else {
  process.env.DATABASE_URL = databaseUrl;

  const sessionBox: { current: { id: string; email: string | null; name: string | null } | null } = {
    current: null,
  };

  const require = createRequire(import.meta.url);
  const nextAuthId = require.resolve("next-auth");
  require.cache[nextAuthId] = {
    id: nextAuthId,
    filename: nextAuthId,
    loaded: true,
    exports: {
      async getServerSession() {
        if (!sessionBox.current) return null;
        return { user: { ...sessionBox.current } };
      },
      default() {
        return async function ok() {
          return new Response("ok");
        };
      },
    },
  };

  type Handler = (request: NextRequest) => Promise<Response>;

  let prisma: PrismaClient;
  let userId = "";
  let otherId = "";
  let waterPost: Handler;
  let waterGet: Handler;
  let waterDelete: Handler;
  let mealsPost: Handler;
  let mealsGet: Handler;
  let rewardsGet: Handler;
  let rewardsPost: Handler;
  let collectionGet: Handler;
  let collectionPost: Handler;
  let accountGet: Handler;
  let accountPut: Handler;
  let chestPost: Handler;

  const DAY = "2026-11-30";

  function asUser(id: string, email: string) {
    sessionBox.current = { id, email, name: "API" };
  }

  function request(path: string, method: string, body?: unknown): NextRequest {
    return new NextRequest(`http://127.0.0.1:3000${path}`, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  async function jsonOf(response: Response): Promise<Record<string, unknown>> {
    const text = await response.text();
    try {
      return JSON.parse(text) as Record<string, unknown>;
    } catch {
      assert.fail(`ответ не JSON (${response.status}): ${text.slice(0, 400)}`);
    }
  }

  before(async () => {
    const db = await import("../src/lib/prisma.ts");
    prisma = db.prisma;
    const water = await import("../src/app/api/water/route.ts");
    const meals = await import("../src/app/api/meals/route.ts");
    const rewards = await import("../src/app/api/rewards/route.ts");
    const collection = await import("../src/app/api/collection/route.ts");
    const account = await import("../src/app/api/account/route.ts");
    const chest = await import("../src/app/api/leaf-chest/route.ts");
    waterPost = water.POST;
    waterGet = water.GET;
    waterDelete = water.DELETE;
    mealsPost = meals.POST;
    mealsGet = meals.GET;
    rewardsGet = rewards.GET;
    rewardsPost = rewards.POST;
    collectionGet = collection.GET;
    collectionPost = collection.POST;
    accountGet = account.GET;
    accountPut = account.PUT;
    chestPost = chest.POST;

    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const user = await prisma.user.create({
      data: {
        email: `api-${stamp}@calorie-vision.test`,
        name: "Старый Профиль",
        timezone: "Europe/Moscow",
        waterTargetMl: 2000,
      },
    });
    const other = await prisma.user.create({
      data: {
        email: `api-other-${stamp}@calorie-vision.test`,
        name: "Другой",
        timezone: "Europe/Moscow",
        waterTargetMl: 2000,
      },
    });
    userId = user.id;
    otherId = other.id;
    asUser(userId, user.email ?? "");
  });

  after(async () => {
    if (!prisma) return;
    await prisma.user.deleteMany({
      where: { id: { in: [userId, otherId].filter(Boolean) } },
    });
    await prisma.$disconnect();
  });

  describe("обработчики API", { concurrency: false }, () => {
  test("без сессии обработчики отвечают 401", async () => {
    sessionBox.current = null;
    try {
      const cases: Array<[string, Handler, NextRequest]> = [
        ["water", waterGet, request(`/api/water?date=${DAY}`, "GET")],
        ["meals", mealsGet, request(`/api/meals?date=${DAY}`, "GET")],
        ["rewards", rewardsGet, request("/api/rewards", "GET")],
        ["collection", collectionGet, request("/api/collection", "GET")],
        ["account", accountGet, request("/api/account", "GET")],
      ];
      for (const [name, handler, req] of cases) {
        const response = await handler(req);
        assert.equal(response.status, 401, name);
        const body = await jsonOf(response);
        assert.match(String(body.error), /Войдите в аккаунт/);
      }
    } finally {
      asUser(userId, "api@calorie-vision.test");
    }
  });

  test("вода: четыре стакана подряд складываются, лишний объём отклоняется", async () => {
    asUser(userId, "api@calorie-vision.test");
    for (let index = 1; index <= 4; index += 1) {
      const response = await waterPost(request("/api/water", "POST", { date: DAY, ml: 250 }));
      assert.equal(response.status, 200, `стакан ${index}`);
      const body = await jsonOf(response);
      assert.equal(body.totalMl, index * 250);
      assert.equal(body.target, 2000);
    }

    const loaded = await jsonOf(await waterGet(request(`/api/water?date=${DAY}`, "GET")));
    const entries = loaded.entries as Array<{ id: string }>;
    assert.equal(loaded.totalMl, 1000);
    assert.equal(entries.length, 4);

    const removed = await waterDelete(request("/api/water", "DELETE", { id: entries[0]?.id }));
    assert.equal(removed.status, 200);
    const afterDelete = await jsonOf(await waterGet(request(`/api/water?date=${DAY}`, "GET")));
    assert.equal(afterDelete.totalMl, 750);
    assert.equal((afterDelete.entries as unknown[]).length, 3);

    const rejected = await waterPost(request("/api/water", "POST", { date: DAY, ml: 0 }));
    assert.equal(rejected.status, 400);
  });

  test("еда: запись видна автору и не видна другому пользователю", async () => {
    asUser(userId, "api@calorie-vision.test");
    const key = "meal-int-0001";
    const saved = await mealsPost(
      request("/api/meals", "POST", {
        date: DAY,
        dishName: "Гречка",
        calories: 180,
        protein: 6,
        fat: 2,
        carbs: 32,
        clientRequestId: key,
      }),
    );
    assert.equal(saved.status, 200);
    const first = await jsonOf(saved);
    const entry = first.entry as { id: string; dishName: string };
    assert.equal(entry.dishName, "Гречка");

    const again = await mealsPost(
      request("/api/meals", "POST", {
        date: DAY,
        dishName: "Гречка",
        calories: 180,
        clientRequestId: key,
      }),
    );
    assert.equal(again.status, 200);
    const second = await jsonOf(again);
    assert.equal((second.entry as { id: string }).id, entry.id);

    const mine = await jsonOf(await mealsGet(request(`/api/meals?date=${DAY}`, "GET")));
    const names = (mine.entries as Array<{ dishName: string }>).map((row) => row.dishName);
    assert.ok(names.includes("Гречка"));

    asUser(otherId, "other@calorie-vision.test");
    const theirs = await jsonOf(await mealsGet(request(`/api/meals?date=${DAY}`, "GET")));
    assert.deepEqual(theirs.entries, []);
    asUser(userId, "api@calorie-vision.test");
  });

  test("награды: пустая очередь и награда после записи в базу", async () => {
    asUser(userId, "api@calorie-vision.test");
    const empty = await jsonOf(await rewardsGet(request("/api/rewards", "GET")));
    assert.ok(Array.isArray(empty.rewards));
    assert.ok((empty.rewards as unknown[]).length > 0);
    const sproutBefore = (empty.rewards as Array<{ key: string; unlocked: boolean }>).find(
      (row) => row.key === "sticker_sprout",
    );
    assert.equal(sproutBefore?.unlocked, false);

    const closed = await rewardsPost(request("/api/rewards", "POST", { source: "next" }));
    assert.equal(closed.status, 200);
    const closedBody = await jsonOf(closed);
    assert.equal(closedBody.newlyGranted, false);
    assert.match(String(closedBody.error), /Нет готового сундука/);

    await prisma.userReward.create({
      data: {
        userId,
        rewardKey: "sticker_sprout",
        source: "quest",
        sourceKey: "integration:sprout",
      },
    });
    const loaded = await jsonOf(await rewardsGet(request("/api/rewards", "GET")));
    const sprout = (loaded.rewards as Array<{ key: string; unlocked: boolean }>).find(
      (row) => row.key === "sticker_sprout",
    );
    assert.equal(sprout?.unlocked, true);
  });

  test("коллекция: обмен листиков и отметка просмотра", async () => {
    asUser(userId, "api@calorie-vision.test");
    const denied = await collectionPost(
      request("/api/collection", "POST", { action: "exchange", setKey: "fruits", rewardKey: "fruit_apple" }),
    );
    assert.equal(denied.status, 400);
    const deniedBody = await jsonOf(denied);
    assert.match(String(deniedBody.error), /10 листиков/);

    await prisma.userCollectionDust.create({
      data: { userId, setKey: "fruits", amount: 10 },
    });
    const exchanged = await collectionPost(
      request("/api/collection", "POST", { action: "exchange", setKey: "fruits", rewardKey: "fruit_apple" }),
    );
    assert.equal(exchanged.status, 200);
    const payload = await jsonOf(exchanged);
    const fruits = (payload.sets as Array<{ key: string; dust: number; items: Array<{ key: string; owned: boolean; unseen: boolean }> }>).find(
      (set) => set.key === "fruits",
    );
    assert.ok(fruits);
    assert.equal(fruits?.dust, 0);
    const apple = fruits?.items.find((item) => item.key === "fruit_apple");
    assert.equal(apple?.owned, true);
    assert.equal(apple?.unseen, true);

    const seen = await collectionPost(
      request("/api/collection", "POST", { action: "seen", rewardKey: "fruit_apple" }),
    );
    assert.equal(seen.status, 200);
    const after = await jsonOf(seen);
    const fruitsAfter = (after.sets as typeof payload.sets).find((set) => set.key === "fruits");
    const appleAfter = fruitsAfter?.items.find((item) => item.key === "fruit_apple");
    assert.equal(appleAfter?.unseen, false);
  });

  test("аккаунт: профиль читается и имя с целью воды сохраняются", async () => {
    asUser(userId, "api@calorie-vision.test");
    const loaded = await jsonOf(await accountGet(request("/api/account", "GET")));
    assert.equal(loaded.email, (await prisma.user.findUnique({ where: { id: userId } }))?.email);
    assert.equal(loaded.firstName, "Старый");
    assert.equal(loaded.lastName, "Профиль");
    assert.equal(loaded.waterTargetMl, 2000);

    const saved = await accountPut(
      request("/api/account", "PUT", { firstName: "Ира", lastName: "Тест", waterTargetMl: 2500 }),
    );
    assert.equal(saved.status, 200);
    const body = await jsonOf(saved);
    assert.equal(body.firstName, "Ира");
    assert.equal(body.lastName, "Тест");
    assert.equal(body.waterTargetMl, 2500);

    const again = await jsonOf(await accountGet(request("/api/account", "GET")));
    assert.equal(again.firstName, "Ира");
    assert.equal(again.waterTargetMl, 2500);

    const bad = await accountPut(request("/api/account", "PUT", { waterTargetMl: 10 }));
    assert.equal(bad.status, 400);
  });

  test("сундук: открывается один раз и отдаёт награду", async () => {
    asUser(userId, "api@calorie-vision.test");
    await prisma.leafSpark.createMany({
      data: [
        { userId, dateKey: "2026-01-01", food: true },
        { userId, dateKey: "2026-01-02", food: true },
        { userId, dateKey: "2026-01-03", food: true },
      ],
    });
    await prisma.leafChest.create({
      data: { userId, seq: 1, rarity: "common", combo: false },
    });

    const opened = await chestPost(request("/api/leaf-chest", "POST", { action: "open" }));
    assert.equal(opened.status, 200);
    const body = await jsonOf(opened);
    assert.equal(body.opened, true);
    assert.ok(body.reward);

    const stored = await prisma.leafChest.findFirst({ where: { userId, seq: 1 } });
    assert.ok(stored?.openedAt);

    const second = await jsonOf(await chestPost(request("/api/leaf-chest", "POST", { action: "open" })));
    assert.equal(second.opened, false);
  });
  });
}
