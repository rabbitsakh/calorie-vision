/**
 * POST /api/rewards: неготовый сундук не отвечает 400, параллельные открытия — одна выдача.
 */

import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, before, describe, test } from "node:test";
import { PrismaClient } from "@prisma/client";
import { NextRequest } from "next/server";
import { shiftDateKeyUtc } from "./streak-utils.ts";
import { toDateKeyTz } from "./dates.ts";
import { installRewardMemory, type RewardMemory } from "./reward-memory.ts";
import { questDaySourceKey } from "./rewards.ts";

process.env.DATABASE_URL ||= "mysql://calorie:password@127.0.0.1:3306/calorie_vision";
process.env.NEXTAUTH_SECRET ||= "test-secret-test-secret-test-secret";
process.env.NEXTAUTH_URL ||= "http://localhost:3000";
process.env.FUNNEL_ANALYTICS = "off";

const USER = "user-1";

let waitForTwin: (() => Promise<void>) | null = null;

const require = createRequire(import.meta.url);
const nextAuthId = require.resolve("next-auth");
require.cache[nextAuthId] = {
  id: nextAuthId,
  filename: nextAuthId,
  loaded: true,
  exports: {
    async getServerSession() {
      if (waitForTwin) await waitForTwin();
      return { user: { id: USER } };
    },
    default() {
      return async function unauthorized() {
        return new Response(JSON.stringify({ error: "Войдите в аккаунт" }), { status: 401 });
      };
    },
  },
};

let memory: RewardMemory;
let post: (body: unknown) => Promise<Response>;
let resetReadyOpenCoalesceForTests: () => void;

before(async () => {
  const [{ prisma }, readyList, route] = await Promise.all([
    import("./prisma.ts"),
    import("./chest-ready-list.ts"),
    import("../app/api/rewards/route.ts"),
  ]);
  resetReadyOpenCoalesceForTests = readyList.resetReadyOpenCoalesceForTests;
  memory = installRewardMemory(prisma as unknown as PrismaClient);
  post = (body) =>
    route.POST(
      new NextRequest("http://localhost:3000/api/rewards", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
});

after(() => {
  waitForTwin = null;
  resetReadyOpenCoalesceForTests?.();
});

function seedUser() {
  memory.reset();
  resetReadyOpenCoalesceForTests();
  waitForTwin = null;
  memory.users.push({ id: USER, timezone: "UTC" });
}

describe("POST /api/rewards", () => {
  test("серия ещё не дошла — 200 и пустая очередь, а не 400", async () => {
    seedUser();
    const response = await post({ source: "streak", milestone: 7 });
    const body = (await response.json()) as { error?: string; newlyGranted?: boolean; readyCount?: number };
    assert.equal(response.status, 200);
    assert.equal(body.newlyGranted, false);
    assert.equal(body.readyCount, 0);
    assert.match(body.error ?? "", /Серия/);
    assert.equal(memory.rewards.length, 0);
  });

  test("битая веха по-прежнему 400", async () => {
    seedUser();
    const response = await post({ source: "streak", milestone: 3 });
    const body = (await response.json()) as { error?: string };
    assert.equal(response.status, 400);
    assert.match(body.error ?? "", /вех/i);
  });

  test("отметка без даты остаётся 400", async () => {
    seedUser();
    const response = await post({ source: "quest", action: "mark" });
    const body = (await response.json()) as { error?: string };
    assert.equal(response.status, 400);
    assert.match(body.error ?? "", /date/i);
  });

  test("три спокойных дня открываются одним сундуком даже двумя запросами сразу", async () => {
    seedUser();
    const today = toDateKeyTz(new Date(), "UTC");
    for (let index = 1; index <= 3; index += 1) {
      memory.rewards.push({
        id: `day-${index}`,
        userId: USER,
        rewardKey: "quest_day",
        source: "quest",
        sourceKey: questDaySourceKey(shiftDateKeyUtc(today, -index)),
        unlockedAt: new Date(),
      });
    }

    let arrived = 0;
    let releaseBoth!: () => void;
    const bothHere = new Promise<void>((resolve) => {
      releaseBoth = resolve;
    });
    waitForTwin = async () => {
      arrived += 1;
      if (arrived >= 2) releaseBoth();
      await bothHere;
    };

    const [first, second] = await Promise.all([
      post({ source: "next", action: "open" }),
      post({ source: "next", action: "open" }),
    ]);
    const a = (await first.json()) as { newlyGranted?: boolean; reward?: { key?: string } | null };
    const b = (await second.json()) as { newlyGranted?: boolean; reward?: { key?: string } | null };
    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    assert.equal(a.newlyGranted, true);
    assert.equal(b.newlyGranted, true);
    assert.equal(a.reward?.key, b.reward?.key);
    assert.equal(memory.rewards.filter((row) => row.sourceKey.startsWith("quest-chest:")).length, 1);

    waitForTwin = null;
    const third = await post({ source: "next", action: "open" });
    const again = (await third.json()) as { newlyGranted?: boolean };
    assert.equal(third.status, 200);
    assert.equal(again.newlyGranted, false);
    assert.equal(memory.rewards.filter((row) => row.sourceKey.startsWith("quest-chest:")).length, 1);
  });
});
