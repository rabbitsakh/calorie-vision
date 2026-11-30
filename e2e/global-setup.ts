import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { FullConfig } from "@playwright/test";
import { encode } from "next-auth/jwt";
import { prepareIphoneUser, seedReadyChest, withTestPrisma } from "./iphone-seed";
import { IPHONE_STORAGE_PATH, SESSION_COOKIE } from "./iphone-user";
import { readTestDatabaseUrl } from "./test-database";

type StorageCookie = {
  name: string;
  value: string;
  domain: string;
  path: string;
  expires: number;
  httpOnly: boolean;
  secure: boolean;
  sameSite: "Lax" | "Strict" | "None";
};

function writeStorage(cookies: StorageCookie[]) {
  mkdirSync(dirname(IPHONE_STORAGE_PATH), { recursive: true });
  writeFileSync(IPHONE_STORAGE_PATH, JSON.stringify({ cookies, origins: [] }));
}

/**
 * Готовит тестового пользователя и куку сессии для проекта iphone.
 * Без CV_TEST_DATABASE_URL пишет пустое состояние: гостевые тесты не ходят в базу.
 */
export default async function globalSetup(_config: FullConfig) {
  const url = readTestDatabaseUrl();
  if (!url) {
    writeStorage([]);
    return;
  }

  const secret = process.env.NEXTAUTH_SECRET?.trim();
  if (!secret) {
    throw new Error("Для сессии iPhone нужен NEXTAUTH_SECRET. К проду не подключаемся.");
  }

  process.env.DATABASE_URL = url;
  const user = await withTestPrisma(async (prisma) => {
    const row = await prepareIphoneUser(prisma);
    await seedReadyChest(prisma, row.id);
    return row;
  });

  const maxAge = 60 * 60;
  // Сессионный JWT next-auth шифруется без salt: так его читает getToken.
  const token = await encode({
    token: {
      sub: user.id,
      id: user.id,
      email: user.email,
      name: user.name,
    },
    secret,
    maxAge,
  });

  writeStorage([
    {
      name: SESSION_COOKIE,
      value: token,
      domain: "127.0.0.1",
      path: "/",
      expires: Math.floor(Date.now() / 1000) + maxAge,
      httpOnly: true,
      secure: false,
      sameSite: "Lax",
    },
  ]);
}
