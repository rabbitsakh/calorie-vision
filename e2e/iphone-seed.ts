import { PrismaClient } from "@prisma/client";
import { IPHONE_E2E_EMAIL } from "./iphone-user";
import { readTestDatabaseUrl } from "./test-database";

export function moscowDateKey(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Europe/Moscow",
  }).formatToParts(now);
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

export async function withTestPrisma<T>(run: (prisma: PrismaClient) => Promise<T>): Promise<T> {
  const url = readTestDatabaseUrl();
  if (!url) {
    throw new Error("Нет CV_TEST_DATABASE_URL");
  }
  process.env.DATABASE_URL = url;
  const prisma = new PrismaClient();
  try {
    return await run(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

export async function prepareIphoneUser(prisma: PrismaClient) {
  return prisma.user.upsert({
    where: { email: IPHONE_E2E_EMAIL },
    create: {
      email: IPHONE_E2E_EMAIL,
      name: "iPhone E2E",
      timezone: "Europe/Moscow",
      waterTargetMl: 2000,
    },
    update: {
      name: "iPhone E2E",
      timezone: "Europe/Moscow",
      waterTargetMl: 2000,
    },
  });
}

export async function clearIphoneWater(prisma: PrismaClient, userId: string, date: string) {
  await prisma.waterEntry.deleteMany({ where: { userId, date } });
}

/** Три старых листка и неоткрытый сундук. Сегодняшний день не трогаем. */
export async function seedReadyChest(prisma: PrismaClient, userId: string) {
  await prisma.leafChest.deleteMany({ where: { userId } });
  await prisma.leafSpark.deleteMany({ where: { userId } });
  await prisma.leafChestLedger.deleteMany({ where: { userId } });
  await prisma.userReward.deleteMany({ where: { userId, source: "leaf" } });
  await prisma.userCollectionDust.deleteMany({ where: { userId } });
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
}
