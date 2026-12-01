/**
 * Экономика сундуков: выдача, повтор, листики, параллельные запросы.
 * Шансы, pity и пыль здесь только проверяются, не задаются заново.
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { PrismaClient } from "@prisma/client";
import {
  COLLECTION_ITEMS,
  DUST_BY_RARITY,
  DUST_EXCHANGE_COST,
} from "./collection-sets.ts";
import { shiftDateKeyUtc } from "./streak-utils.ts";
import { toDateKeyTz } from "./dates.ts";
import { grantGymChestForDate } from "./gym-reward-grant.ts";
import { openLeafChest, syncLeafWorld } from "./leaf-chest-sync.ts";
import { prisma } from "./prisma.ts";
import {
  coalesceReadyOpen,
  listReadyChests,
  resetReadyOpenCoalesceForTests,
} from "./chest-ready-list.ts";
import { installRewardMemory, type RewardMemory } from "./reward-memory.ts";
import { grantChestReward, markQuestDayComplete } from "./reward-grant.ts";
import { hashSalt, pickRewardKey, questDaySourceKey, rewardDef } from "./rewards.ts";

const USER = "user-economy";

let memory: RewardMemory;

before(() => {
  memory = installRewardMemory(prisma as unknown as PrismaClient);
});

after(() => {
  resetReadyOpenCoalesceForTests();
});

function todayKey(): string {
  return toDateKeyTz(new Date(), "UTC");
}

function seedUser() {
  memory.reset();
  resetReadyOpenCoalesceForTests();
  memory.users.push({ id: USER, timezone: "UTC" });
}

describe("выдача награды", () => {
  test("первый сундук берёт ключ из каталога, повтор тот же источник не дублирует", async () => {
    seedUser();
    const sourceKey = "quest-chest:1";
    const expected = pickRewardKey([], hashSalt(sourceKey), { priorGrantCount: 0 });
    const first = await grantChestReward(USER, "quest", sourceKey, sourceKey);
    assert.equal(first.newlyGranted, true);
    assert.equal(first.reward.key, expected);
    assert.equal(memory.rewards.filter((row) => row.sourceKey === sourceKey).length, 1);

    const again = await grantChestReward(USER, "quest", sourceKey, sourceKey);
    assert.equal(again.newlyGranted, false);
    assert.equal(again.reward.key, expected);
    assert.equal(memory.rewards.filter((row) => row.sourceKey === sourceKey).length, 1);
  });

  test("четвёртая выдача попадает в pity, как pickRewardKey", async () => {
    seedUser();
    for (let index = 1; index <= 3; index += 1) {
      await grantChestReward(USER, "quest", `quest-chest:${index}`, `quest-chest:${index}`);
    }
    const owned = memory.rewards
      .filter((row) => row.source !== "meta" && !row.rewardKey.startsWith("quest_day"))
      .map((row) => row.rewardKey);
    const sourceKey = "quest-chest:4";
    const expected = pickRewardKey(owned, hashSalt(sourceKey), { priorGrantCount: owned.length });
    const fourth = await grantChestReward(USER, "quest", sourceKey, sourceKey);
    assert.equal(fourth.newlyGranted, true);
    assert.equal(fourth.reward.key, expected);
    assert.notEqual(rewardDef(expected)?.rarity, "common");
  });

  test("повторная отметка спокойного дня не добавляет второй зачёт", async () => {
    seedUser();
    const date = "2026-11-01";
    const sourceKey = questDaySourceKey(date);
    const first = await markQuestDayComplete(USER, date, sourceKey);
    assert.equal(first.newlyMarked, true);
    assert.equal(first.questDayCount, 1);
    const second = await markQuestDayComplete(USER, date, sourceKey);
    assert.equal(second.newlyMarked, false);
    assert.equal(second.questDayCount, 1);
    assert.equal(memory.rewards.filter((row) => row.sourceKey === sourceKey).length, 1);
  });

  test("параллельная выдача одного сундука оставляет одну строку", async () => {
    seedUser();
    const sourceKey = "week:2026-11-23";
    const settled = await Promise.allSettled([
      grantChestReward(USER, "week", sourceKey, sourceKey),
      grantChestReward(USER, "week", sourceKey, sourceKey),
    ]);
    assert.equal(memory.rewards.filter((row) => row.sourceKey === sourceKey).length, 1);
    assert.ok(settled.some((item) => item.status === "fulfilled"));
  });
});

describe("зал", () => {
  test("тренировка даёт один зачёт на день, повтор и гонка не добавляют второй", async () => {
    seedUser();
    const today = todayKey();
    memory.sessions.push({
      id: "session-1",
      userId: USER,
      date: today,
      createdAt: new Date(),
      startedAt: new Date(Date.now() - 30 * 60 * 1000),
      endedAt: new Date(),
      exercises: [
        {
          name: "Жим",
          kind: "strength",
          catalogId: null,
          sets: [
            {
              completed: true,
              setType: "working",
              weightKg: 40,
              reps: 8,
              distanceKm: null,
              durationSec: null,
            },
          ],
        },
      ],
    });

    const first = await grantGymChestForDate(USER, today);
    assert.equal(first.action, "grant");
    const second = await grantGymChestForDate(USER, today);
    assert.equal(second.action, "skip");
    if (second.action === "skip") assert.equal(second.reason, "day-already-credited");
    assert.equal(memory.rewards.filter((row) => row.rewardKey === "quest_day").length, 1);

    memory.rewards.length = 0;
    const raced = await Promise.all([
      grantGymChestForDate(USER, today),
      grantGymChestForDate(USER, today),
    ]);
    const grants = raced.filter((item) => item.action === "grant");
    assert.equal(grants.length, 1);
    assert.equal(memory.rewards.filter((row) => row.rewardKey === "quest_day").length, 1);
  });
});

describe("листики", () => {
  test("тарелка старше четверти часа ставит листок", async () => {
    seedUser();
    const today = todayKey();
    memory.meals.push({
      id: "meal-1",
      userId: USER,
      date: shiftDateKeyUtc(today, -1),
      calories: 200,
      createdAt: new Date(Date.now() - 20 * 60 * 1000),
    });
    const synced = await syncLeafWorld(USER);
    assert.equal(synced.view.filled, 1);
    assert.equal(memory.sparks.length, 1);
    assert.equal(memory.sparks[0]?.food, true);
    assert.equal(memory.sparks[0]?.workout, false);
  });

  test("дубль обычной вещи даёт 1 листик, повторное открытие не добавляет", async () => {
    seedUser();
    assert.equal(DUST_EXCHANGE_COST, 10);
    assert.deepEqual(DUST_BY_RARITY, { common: 1, rare: 3, epic: 8, legendary: 20 });
    for (const item of COLLECTION_ITEMS) {
      // Сезонные обычные тоже заняты: иначе с 1 декабря пул зимы отдаёт предмет, а не пыль.
      if (item.rarity !== "common" || item.completion) continue;
      memory.rewards.push({
        id: `owned-${item.key}`,
        userId: USER,
        rewardKey: item.key,
        source: "leaf",
        sourceKey: `owned:${item.key}`,
        unlockedAt: new Date(),
      });
    }
    memory.chests.push({
      id: "chest-1",
      userId: USER,
      seq: 1,
      rarity: "common",
      combo: false,
      rewardKey: null,
      openedAt: null,
    });

    const opened = await openLeafChest(USER);
    assert.equal(opened.opened, true);
    assert.equal(opened.dust?.amount, 1);
    assert.equal(memory.dust.reduce((sum, row) => sum + row.amount, 0), 1);
    const rewardsBefore = memory.rewards.length;

    const again = await openLeafChest(USER);
    assert.equal(again.opened, false);
    assert.equal(again.dust, null);
    assert.equal(memory.dust.reduce((sum, row) => sum + row.amount, 0), 1);
    assert.equal(memory.rewards.length, rewardsBefore);
  });

  test("параллельное открытие листового сундука пишет одну награду", async () => {
    seedUser();
    memory.chests.push({
      id: "chest-2",
      userId: USER,
      seq: 1,
      rarity: "common",
      combo: false,
      rewardKey: null,
      openedAt: null,
    });
    const settled = await Promise.all([openLeafChest(USER), openLeafChest(USER)]);
    const leafRewards = memory.rewards.filter((row) => row.sourceKey === "leaf-chest:1");
    assert.equal(leafRewards.length, 1);
    assert.ok(settled.some((item) => item.opened));
  });
});

describe("очередь готовых", () => {
  test("три спокойных дня дают квестовый сундук, закрытая серия из очереди уходит", async () => {
    seedUser();
    const today = todayKey();
    for (let index = 1; index <= 3; index += 1) {
      const date = shiftDateKeyUtc(today, -index);
      memory.rewards.push({
        id: `day-${index}`,
        userId: USER,
        rewardKey: "quest_day",
        source: "quest",
        sourceKey: questDaySourceKey(date),
        unlockedAt: new Date(),
      });
    }
    const listed = await listReadyChests(USER);
    assert.equal(listed.queue[0]?.source, "quest");
    assert.equal(listed.questDayCount, 3);
    assert.equal(listed.openedQuestChests, 0);
    assert.equal(listed.todayMarked, false);

    memory.rewards.length = 0;
    for (let index = 0; index < 7; index += 1) {
      memory.meals.push({
        id: `streak-${index}`,
        userId: USER,
        date: shiftDateKeyUtc(today, -index),
        calories: 100,
        createdAt: new Date(),
      });
    }
    const withStreak = await listReadyChests(USER);
    assert.ok(withStreak.queue.some((item) => item.sourceKey === "streak:7"));

    memory.rewards.push({
      id: "owned-streak",
      userId: USER,
      rewardKey: "sticker_sprout",
      source: "streak",
      sourceKey: "streak:7",
      unlockedAt: new Date(),
    });
    const owned = await listReadyChests(USER);
    assert.equal(
      owned.queue.some((item) => item.sourceKey === "streak:7"),
      false,
    );
  });

  test("параллельные открытия с одним ключом выполняют выдачу один раз", async () => {
    resetReadyOpenCoalesceForTests();
    let runs = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const first = coalesceReadyOpen("user|next", async () => {
      runs += 1;
      await gate;
      return "opened";
    });
    const second = coalesceReadyOpen("user|next", async () => {
      runs += 1;
      return "second";
    });
    release();
    const [a, b] = await Promise.all([first, second]);
    assert.equal(runs, 1);
    assert.equal(a, "opened");
    assert.equal(b, "opened");

    const third = await coalesceReadyOpen("user|next", async () => {
      runs += 1;
      return "next-chest";
    });
    assert.equal(third, "next-chest");
    assert.equal(runs, 2);
  });
});
