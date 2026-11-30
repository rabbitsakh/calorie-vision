/**
 * Память вместо MySQL для тестов выдачи сундуков.
 * Уникальный (userId, sourceKey) и (userId, seq) ведут себя как в схеме.
 */

import { Prisma, type PrismaClient } from "@prisma/client";

export type MemoryReward = {
  id: string;
  userId: string;
  rewardKey: string;
  source: string;
  sourceKey: string;
  unlockedAt: Date;
};

export type MemoryMeal = {
  id: string;
  userId: string;
  date: string;
  calories: number;
  createdAt: Date;
};

export type MemorySession = {
  id: string;
  userId: string;
  date: string;
  createdAt: Date;
  startedAt: Date | null;
  endedAt: Date | null;
  exercises: Array<{
    name: string;
    kind: string | null;
    catalogId: string | null;
    sets: Array<{
      completed: boolean | null;
      setType: string | null;
      weightKg: number | null;
      reps: number | null;
      distanceKm: number | null;
      durationSec: number | null;
    }>;
  }>;
};

export type MemorySpark = {
  id: string;
  userId: string;
  dateKey: string;
  food: boolean;
  workout: boolean;
  spare: boolean;
};

export type MemoryChest = {
  id: string;
  userId: string;
  seq: number;
  rarity: string;
  combo: boolean;
  rewardKey: string | null;
  openedAt: Date | null;
};

export type MemoryLedger = {
  userId: string;
  commonStreak: number;
  sinceGold: number;
  spareLeaf: boolean;
};

export type MemoryDust = {
  id: string;
  userId: string;
  setKey: string;
  amount: number;
};

export type MemoryChallenge = {
  id: string;
  userId: string;
  weekStart: string;
  challengeKey: string;
  completedAt: Date | null;
};

export type RewardMemory = {
  users: Array<{ id: string; timezone: string | null }>;
  rewards: MemoryReward[];
  meals: MemoryMeal[];
  freezes: Array<{ userId: string; date: string; weekStart: string }>;
  challenges: MemoryChallenge[];
  sessions: MemorySession[];
  sparks: MemorySpark[];
  chests: MemoryChest[];
  ledgers: MemoryLedger[];
  dust: MemoryDust[];
  reset: () => void;
};

function uniqueConflict(): Error {
  return new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
    code: "P2002",
    clientVersion: "test",
  });
}

type Where = Record<string, unknown>;

function rewardMatches(row: MemoryReward, where: Where | undefined): boolean {
  if (!where) return true;
  if (typeof where.userId === "string" && row.userId !== where.userId) return false;
  if (typeof where.source === "string" && row.source !== where.source) return false;
  const rewardKey = where.rewardKey;
  if (typeof rewardKey === "string" && row.rewardKey !== rewardKey) return false;
  if (rewardKey && typeof rewardKey === "object") {
    const starts = (rewardKey as { startsWith?: string }).startsWith;
    if (starts && !row.rewardKey.startsWith(starts)) return false;
  }
  const sourceKey = where.sourceKey;
  if (typeof sourceKey === "string" && row.sourceKey !== sourceKey) return false;
  if (sourceKey && typeof sourceKey === "object") {
    const key = sourceKey as { in?: string[]; startsWith?: string; endsWith?: string };
    if (key.in && !key.in.includes(row.sourceKey)) return false;
    if (key.startsWith && !row.sourceKey.startsWith(key.startsWith)) return false;
    if (key.endsWith && !row.sourceKey.endsWith(key.endsWith)) return false;
  }
  if (Array.isArray(where.OR) && !where.OR.some((part) => rewardMatches(row, part as Where))) {
    return false;
  }
  if (where.NOT) {
    const parts = Array.isArray(where.NOT) ? where.NOT : [where.NOT];
    if (parts.some((part) => rewardMatches(row, part as Where))) return false;
  }
  const notReward = where.NOT as { rewardKey?: string } | undefined;
  if (notReward && !Array.isArray(where.NOT) && typeof notReward.rewardKey === "string") {
    if (row.rewardKey === notReward.rewardKey) return false;
  }
  return true;
}

export function installRewardMemory(prisma: PrismaClient): RewardMemory {
  let seq = 0;
  const nid = () => `mem-${++seq}`;
  const memory: RewardMemory = {
    users: [],
    rewards: [],
    meals: [],
    freezes: [],
    challenges: [],
    sessions: [],
    sparks: [],
    chests: [],
    ledgers: [],
    dust: [],
    reset() {
      memory.users.length = 0;
      memory.rewards.length = 0;
      memory.meals.length = 0;
      memory.freezes.length = 0;
      memory.challenges.length = 0;
      memory.sessions.length = 0;
      memory.sparks.length = 0;
      memory.chests.length = 0;
      memory.ledgers.length = 0;
      memory.dust.length = 0;
    },
  };

  let chain: Promise<void> = Promise.resolve();
  const locked = <T>(fn: () => Promise<T> | T): Promise<T> => {
    const run = chain.then(fn);
    chain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };

  const client = prisma as unknown as Record<string, unknown>;

  client.user = {
    async findUnique({ where }: { where: { id: string } }) {
      return memory.users.find((user) => user.id === where.id) ?? null;
    },
  };

  client.userReward = {
    async findUnique({ where }: { where: { userId_sourceKey?: { userId: string; sourceKey: string } } }) {
      const key = where.userId_sourceKey;
      if (!key) return null;
      return (
        memory.rewards.find((row) => row.userId === key.userId && row.sourceKey === key.sourceKey) ?? null
      );
    },
    async findMany({ where }: { where?: Where }) {
      return memory.rewards.filter((row) => rewardMatches(row, where));
    },
    async count({ where }: { where?: Where }) {
      return memory.rewards.filter((row) => rewardMatches(row, where)).length;
    },
    async create({ data }: { data: Omit<MemoryReward, "id" | "unlockedAt"> & { unlockedAt?: Date } }) {
      return locked(() => {
        if (memory.rewards.some((row) => row.userId === data.userId && row.sourceKey === data.sourceKey)) {
          throw uniqueConflict();
        }
        const row: MemoryReward = {
          id: nid(),
          unlockedAt: data.unlockedAt ?? new Date(),
          userId: data.userId,
          rewardKey: data.rewardKey,
          source: data.source,
          sourceKey: data.sourceKey,
        };
        memory.rewards.push(row);
        return row;
      });
    },
  };

  client.mealEntry = {
    async findMany({ where }: { where?: { userId?: string; date?: { in?: string[] } } }) {
      return memory.meals.filter((meal) => {
        if (where?.userId && meal.userId !== where.userId) return false;
        if (where?.date?.in && !where.date.in.includes(meal.date)) return false;
        return true;
      });
    },
    async count({ where }: { where?: { userId?: string; date?: string } }) {
      return memory.meals.filter((meal) => {
        if (where?.userId && meal.userId !== where.userId) return false;
        if (where?.date && meal.date !== where.date) return false;
        return true;
      }).length;
    },
  };

  client.streakFreeze = {
    async findMany({ where }: { where?: { userId?: string } }) {
      return memory.freezes.filter((row) => !where?.userId || row.userId === where.userId);
    },
    async findFirst({ where }: { where?: { userId?: string; weekStart?: string } }) {
      return (
        memory.freezes.find(
          (row) =>
            (!where?.userId || row.userId === where.userId) &&
            (!where?.weekStart || row.weekStart === where.weekStart),
        ) ?? null
      );
    },
  };

  client.userChallenge = {
    async findMany({
      where,
      take,
    }: {
      where?: { userId?: string; completedAt?: { not: null } };
      take?: number;
    }) {
      const rows = memory.challenges
        .filter((row) => {
          if (where?.userId && row.userId !== where.userId) return false;
          if (where?.completedAt && "not" in where.completedAt && row.completedAt == null) return false;
          return true;
        })
        .sort((a, b) => (a.completedAt?.getTime() ?? 0) - (b.completedAt?.getTime() ?? 0));
      return take != null ? rows.slice(0, take) : rows;
    },
  };

  client.workoutSession = {
    async findMany({ where }: { where?: { userId?: string; date?: string; endedAt?: { not: null } } }) {
      return memory.sessions
        .filter((session) => {
          if (where?.userId && session.userId !== where.userId) return false;
          if (where?.date && session.date !== where.date) return false;
          if (where?.endedAt && "not" in where.endedAt && session.endedAt == null) return false;
          return true;
        })
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id));
    },
  };

  client.leafSpark = {
    async findMany({ where }: { where?: { userId?: string } }) {
      return memory.sparks.filter((row) => !where?.userId || row.userId === where.userId);
    },
    async upsert({
      where,
      create,
      update,
    }: {
      where: { userId_dateKey: { userId: string; dateKey: string } };
      create: Omit<MemorySpark, "id">;
      update: Partial<Pick<MemorySpark, "food" | "workout" | "spare">>;
    }) {
      return locked(() => {
        const key = where.userId_dateKey;
        const existing = memory.sparks.find(
          (row) => row.userId === key.userId && row.dateKey === key.dateKey,
        );
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const row: MemorySpark = { id: nid(), ...create };
        memory.sparks.push(row);
        return row;
      });
    },
  };

  client.leafChest = {
    async findMany({ where }: { where?: { userId?: string } }) {
      return memory.chests
        .filter((row) => !where?.userId || row.userId === where.userId)
        .sort((a, b) => a.seq - b.seq);
    },
    async create({ data }: { data: Omit<MemoryChest, "id" | "rewardKey" | "openedAt"> & { rewardKey?: string | null } }) {
      return locked(() => {
        if (memory.chests.some((row) => row.userId === data.userId && row.seq === data.seq)) {
          throw uniqueConflict();
        }
        const row: MemoryChest = {
          id: nid(),
          rewardKey: data.rewardKey ?? null,
          openedAt: null,
          userId: data.userId,
          seq: data.seq,
          rarity: data.rarity,
          combo: data.combo,
        };
        memory.chests.push(row);
        return row;
      });
    },
    async updateMany({
      where,
      data,
    }: {
      where: { userId: string; seq: number; openedAt: null };
      data: { rewardKey?: string | null; openedAt?: Date };
    }) {
      return locked(() => {
        let count = 0;
        for (const chest of memory.chests) {
          if (chest.userId !== where.userId || chest.seq !== where.seq) continue;
          if (where.openedAt === null && chest.openedAt != null) continue;
          if (data.rewardKey !== undefined) chest.rewardKey = data.rewardKey;
          if (data.openedAt !== undefined) chest.openedAt = data.openedAt;
          count += 1;
        }
        return { count };
      });
    },
  };

  client.leafChestLedger = {
    async findUnique({ where }: { where: { userId: string } }) {
      return memory.ledgers.find((row) => row.userId === where.userId) ?? null;
    },
    async upsert({
      where,
      create,
      update,
    }: {
      where: { userId: string };
      create: MemoryLedger;
      update: Partial<Pick<MemoryLedger, "commonStreak" | "sinceGold" | "spareLeaf">>;
    }) {
      return locked(() => {
        const existing = memory.ledgers.find((row) => row.userId === where.userId);
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        memory.ledgers.push({ ...create });
        return create;
      });
    },
  };

  client.userCollectionDust = {
    async upsert({
      where,
      create,
      update,
    }: {
      where: { userId_setKey: { userId: string; setKey: string } };
      create: Omit<MemoryDust, "id">;
      update: { amount?: { increment?: number } };
    }) {
      return locked(() => {
        const key = where.userId_setKey;
        const existing = memory.dust.find((row) => row.userId === key.userId && row.setKey === key.setKey);
        if (existing) {
          existing.amount += update.amount?.increment ?? 0;
          return existing;
        }
        const row: MemoryDust = { id: nid(), ...create };
        memory.dust.push(row);
        return row;
      });
    },
  };

  client.$transaction = async (fn: (tx: PrismaClient) => Promise<unknown>) => fn(prisma);

  return memory;
}
