import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { setFunnelProvidersForTests } from "./funnel-analytics.ts";

process.env.DATABASE_URL ||= "mysql://calorie:password@127.0.0.1:3306/calorie_vision";
process.env.NEXTAUTH_SECRET = "test-secret-auth-options-p7";
process.env.NEXTAUTH_URL = "http://localhost:3000";
process.env.NODE_ENV = "test";
process.env.FUNNEL_ANALYTICS = "off";

for (const key of [
  "TELEGRAM_BOT_TOKEN",
  "EMAIL_SERVER",
  "EMAIL_SERVER_HOST",
  "EMAIL_SERVER_USER",
  "EMAIL_SERVER_PASSWORD",
  "EMAIL_SERVER_PORT",
  "EMAIL_FROM",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "VK_CLIENT_ID",
  "VK_CLIENT_SECRET",
  "YANDEX_CLIENT_ID",
  "YANDEX_CLIENT_SECRET",
]) {
  delete process.env[key];
}

type UserRow = {
  id: string;
  email: string | null;
  phone: string | null;
  name: string | null;
  image: string | null;
  emailVerified: Date | null;
  phoneVerified: Date | null;
};

type AccountRow = {
  userId?: string;
  provider?: string;
  providerAccountId?: string;
  state?: string;
  expires_at?: number;
};

const state: {
  users: Map<string, UserRow>;
  accounts: AccountRow[];
  createAttempts: number;
  createError: "unique" | "other" | null;
  accountError: "unique" | "other" | null;
  missNextId: string | null;
  missNextEmail: boolean;
  userLookups: number;
} = {
  users: new Map(),
  accounts: [],
  createAttempts: 0,
  createError: null,
  accountError: null,
  missNextId: null,
  missNextEmail: false,
  userLookups: 0,
};

function blank(partial: Partial<UserRow> & { id: string }): UserRow {
  return {
    email: null,
    phone: null,
    name: null,
    image: null,
    emailVerified: null,
    phoneVerified: null,
    ...partial,
  };
}

function reset(): void {
  state.users.clear();
  state.accounts = [];
  state.createAttempts = 0;
  state.createError = null;
  state.accountError = null;
  state.missNextId = null;
  state.missNextEmail = false;
  state.userLookups = 0;
}

function uniqueError(): Error & { code: string } {
  const error = new Error("unique") as Error & { code: string };
  error.code = "P2002";
  return error;
}

type AuthOptions = {
  secret?: string;
  providers: Array<{ id?: string }>;
  adapter: {
    createUser: (user: Record<string, unknown>) => Promise<UserRow>;
    getUserByEmail: (email: string) => Promise<UserRow | null>;
    getUserByAccount: (account: { provider: string; providerAccountId: string | number }) => Promise<UserRow | null>;
    linkAccount: (account: Record<string, unknown>) => Promise<AccountRow>;
  };
  events: {
    signIn: (message: { user?: { id?: string; email?: string | null; name?: string | null; image?: string | null }; profile?: unknown }) => Promise<void>;
  };
  callbacks: {
    redirect: (params: { url: string; baseUrl: string }) => Promise<string>;
    jwt: (params: { token: Record<string, unknown>; user?: { id?: string } | null }) => Promise<Record<string, unknown>>;
    session: (params: {
      session: { user?: { id?: string; email?: string | null; name?: string | null; image?: string | null; phone?: string | null; isAdmin?: boolean }; expires: string };
      token: { id?: string };
    }) => Promise<{ user?: { id?: string; email?: string | null; name?: string | null; image?: string | null; phone?: string | null; isAdmin?: boolean }; expires: string }>;
  };
};

let authOptions: AuthOptions;
let disconnect: () => Promise<void> = async () => {};

before(async () => {
  const { prisma } = await import("./prisma.ts");
  disconnect = () => prisma.$disconnect();

  prisma.user.findUnique = (async (args: { where?: { id?: string; email?: string; phone?: string } }) => {
    state.userLookups += 1;
    const where = args?.where ?? {};
    if (typeof where.id === "string") {
      if (state.missNextId === where.id) {
        state.missNextId = null;
        return null;
      }
      return state.users.get(where.id) ?? null;
    }
    if (typeof where.email === "string") {
      if (state.missNextEmail) {
        state.missNextEmail = false;
        return null;
      }
      return [...state.users.values()].find((row) => row.email === where.email) ?? null;
    }
    if (typeof where.phone === "string") {
      return [...state.users.values()].find((row) => row.phone === where.phone) ?? null;
    }
    return null;
  }) as typeof prisma.user.findUnique;

  prisma.user.update = (async (args: { where: { id: string }; data: Partial<UserRow> }) => {
    const row = state.users.get(args.where.id);
    if (!row) throw new Error("missing user");
    Object.assign(row, args.data);
    return row;
  }) as typeof prisma.user.update;

  prisma.user.create = (async (args: { data: Partial<UserRow> & { id?: string } }) => {
    state.createAttempts += 1;
    if (state.createError === "unique") throw uniqueError();
    if (state.createError === "other") throw new Error("db down");
    const id = args.data.id ?? `gen-${state.users.size + 1}`;
    const row = blank({
      id,
      email: args.data.email ?? null,
      phone: args.data.phone ?? null,
      name: args.data.name ?? null,
      image: args.data.image ?? null,
      emailVerified: args.data.emailVerified ?? null,
      phoneVerified: args.data.phoneVerified ?? null,
    });
    state.users.set(id, row);
    return row;
  }) as typeof prisma.user.create;

  prisma.account.create = (async (args: { data: AccountRow }) => {
    if (state.accountError === "unique") throw uniqueError();
    if (state.accountError === "other") throw new Error("db down");
    const data = { ...args.data };
    const duplicate = state.accounts.some(
      (row) => row.provider === data.provider && row.providerAccountId === data.providerAccountId,
    );
    if (duplicate) throw uniqueError();
    state.accounts.push(data);
    return data;
  }) as typeof prisma.account.create;

  prisma.account.findUnique = (async (args: {
    where?: { provider_providerAccountId?: { provider: string; providerAccountId: string } };
    include?: { user?: boolean };
  }) => {
    const key = args?.where?.provider_providerAccountId;
    if (!key) return null;
    const found = state.accounts.find(
      (row) => row.provider === key.provider && row.providerAccountId === key.providerAccountId,
    );
    if (!found) return null;
    if (args.include?.user) {
      return { ...found, user: state.users.get(String(found.userId)) ?? null };
    }
    return found;
  }) as typeof prisma.account.findUnique;

  setFunnelProvidersForTests([]);
  authOptions = (await import("./auth-options.ts")).authOptions as unknown as AuthOptions;
});

after(async () => {
  setFunnelProvidersForTests(null);
  await disconnect();
});

beforeEach(() => {
  reset();
});

test("без ключей провайдеры не поднимаются", () => {
  assert.deepEqual(
    authOptions.providers.map((provider) => provider.id),
    [],
  );
  assert.equal(authOptions.secret, "test-secret-auth-options-p7");
});

test("новый вход создаёт пользователя и отмечает регистрацию", async () => {
  const seen: string[] = [];
  setFunnelProvidersForTests([
    {
      id: "test",
      async track(event) {
        seen.push(event.name);
      },
    },
  ]);
  try {
    const created = await authOptions.adapter.createUser({
      id: "vk-1",
      name: " Новая ",
      email: "New@Mail.ru",
      image: null,
      emailVerified: null,
    });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(created.id, "vk-1");
    assert.equal(created.email, "new@mail.ru");
    assert.equal(created.name, "Новая");
    assert.equal(state.createAttempts, 1);
    assert.deepEqual(seen, ["signup"]);
  } finally {
    setFunnelProvidersForTests([]);
  }
});

test("тот же OAuth id не создаёт второго человека и не забирает чужую почту", async () => {
  state.users.set("oauth-1", blank({ id: "oauth-1", name: null }));
  state.users.set("other", blank({ id: "other", email: "taken@mail.ru" }));
  const result = await authOptions.adapter.createUser({
    id: "oauth-1",
    email: "taken@mail.ru",
    name: "Своё имя",
    image: null,
    emailVerified: null,
  });
  assert.equal(result.id, "oauth-1");
  assert.equal(state.users.get("oauth-1")?.email, null);
  assert.equal(state.users.get("oauth-1")?.name, "Своё имя");
  assert.equal(state.users.get("other")?.email, "taken@mail.ru");
  assert.equal(state.createAttempts, 0);
  assert.equal(state.users.size, 2);
});

test("почта важнее телефона, чужой номер к найденному аккаунту не копируется", async () => {
  state.users.set("by-email", blank({ id: "by-email", email: "anna@mail.ru" }));
  state.users.set("by-phone", blank({ id: "by-phone", phone: "+79991234567", name: "Телефон" }));
  const result = await authOptions.adapter.createUser({
    id: "yandex-1",
    email: "Anna@Mail.ru",
    phone: "89991234567",
    name: " Анна ",
    image: "https://example.com/a.png",
    emailVerified: null,
  });
  assert.equal(result.id, "by-email");
  assert.equal(state.users.get("by-email")?.name, "Анна");
  assert.equal(state.users.get("by-email")?.phone, null);
  assert.equal(state.users.get("by-email")?.image, "https://example.com/a.png");
  assert.equal(state.users.get("by-phone")?.name, "Телефон");
  assert.equal(state.createAttempts, 0);
});

test("без почты вход цепляется к аккаунту с тем же телефоном", async () => {
  state.users.set("by-phone", blank({ id: "by-phone", phone: "+79991234567" }));
  const result = await authOptions.adapter.createUser({
    id: "vk-phone",
    email: "  ",
    phone: "+7 999 123-45-67",
    name: "Борис",
    image: null,
    emailVerified: null,
  });
  assert.equal(result.id, "by-phone");
  assert.equal(state.users.get("by-phone")?.name, "Борис");
  assert.equal(state.createAttempts, 0);
});

test("гонка уникального индекса возвращает уже созданного, прочая ошибка пробрасывается", async () => {
  state.users.set("race-id", blank({ id: "race-id", email: null, name: "Уже" }));
  state.missNextId = "race-id";
  state.createError = "unique";
  const raced = await authOptions.adapter.createUser({
    id: "race-id",
    email: "race@mail.ru",
    name: "Поздно",
    image: null,
    emailVerified: null,
  });
  assert.equal(raced.id, "race-id");
  assert.equal(raced.name, "Уже");
  assert.equal(state.createAttempts, 1);

  state.users.set("by-email", blank({ id: "by-email", email: "late@mail.ru", name: null }));
  state.missNextEmail = true;
  state.createError = "unique";
  const late = await authOptions.adapter.createUser({
    id: "late-id",
    email: "late@mail.ru",
    name: "Почта",
    image: null,
    emailVerified: null,
  });
  assert.equal(late.id, "by-email");
  assert.equal(state.users.get("by-email")?.name, "Почта");

  state.createError = "unique";
  await assert.rejects(
    () =>
      authOptions.adapter.createUser({
        id: "nobody",
        email: "nobody@mail.ru",
        name: "Нет",
        image: null,
        emailVerified: null,
      }),
    /unique/,
  );

  state.createError = "other";
  await assert.rejects(
    () =>
      authOptions.adapter.createUser({
        id: "boom",
        email: "boom@mail.ru",
        name: "Сбой",
        image: null,
        emailVerified: null,
      }),
    /db down/,
  );
});

test("пустая почта не ищет пользователя, обычная — находит", async () => {
  state.users.set("u1", blank({ id: "u1", email: "a@b.ru" }));
  const before = state.userLookups;
  assert.equal(await authOptions.adapter.getUserByEmail("  "), null);
  assert.equal(await authOptions.adapter.getUserByEmail(""), null);
  assert.equal(state.userLookups, before);
  const found = await authOptions.adapter.getUserByEmail("a@b.ru");
  assert.equal(found?.id, "u1");
});

test("привязка аккаунта идемпотентна и не пишет лишние поля VK", async () => {
  state.users.set("u1", blank({ id: "u1", email: "a@b.ru", name: "Анна" }));
  const linked = await authOptions.adapter.linkAccount({
    userId: 99,
    type: "oauth",
    provider: "vk",
    providerAccountId: 555,
    access_token: "tok",
    state: "vk-state",
    expires_in: 3600,
  });
  assert.equal(linked.providerAccountId, "555");
  assert.equal(linked.userId, "99");
  assert.equal(linked.state, undefined);
  assert.equal(typeof linked.expires_at, "number");
  assert.equal(state.accounts.length, 1);

  const again = await authOptions.adapter.linkAccount({
    userId: "99",
    type: "oauth",
    provider: "vk",
    providerAccountId: "555",
    access_token: "tok",
  });
  assert.equal(again.providerAccountId, "555");
  assert.equal(state.accounts.length, 1);

  state.accounts[0]!.userId = "u1";
  const user = await authOptions.adapter.getUserByAccount({ provider: "vk", providerAccountId: 555 });
  assert.equal(user?.id, "u1");
  assert.equal(user?.name, "Анна");
  assert.equal(await authOptions.adapter.getUserByAccount({ provider: "google", providerAccountId: "1" }), null);

  state.accountError = "other";
  await assert.rejects(
    () =>
      authOptions.adapter.linkAccount({
        userId: "u1",
        type: "oauth",
        provider: "google",
        providerAccountId: "1",
      }),
    /db down/,
  );

  state.accountError = "unique";
  await assert.rejects(
    () =>
      authOptions.adapter.linkAccount({
        userId: "u1",
        type: "oauth",
        provider: "google",
        providerAccountId: "2",
      }),
    /unique/,
  );
});

test("вход дописывает пустые почту и телефон и не подменяет уже занятую почту", async () => {
  state.users.set("u1", blank({ id: "u1" }));
  await authOptions.events.signIn({
    user: { id: "u1", email: null, name: null, image: null },
    profile: {
      default_email: "New@Mail.ru",
      default_phone: { number: "+79990001122" },
    },
  });
  assert.equal(state.users.get("u1")?.email, "new@mail.ru");
  assert.equal(state.users.get("u1")?.phone, "+79990001122");

  state.users.set("other", blank({ id: "other", email: "busy@mail.ru" }));
  state.users.set("u2", blank({ id: "u2", email: "keep@mail.ru", name: "Своё" }));
  await authOptions.events.signIn({
    user: { id: "u2", email: "keep@mail.ru", name: "Своё" },
    profile: { email: "busy@mail.ru", phone: "+79990000000" },
  });
  assert.equal(state.users.get("u2")?.email, "keep@mail.ru");
  assert.equal(state.users.get("u2")?.name, "Своё");

  const lookups = state.userLookups;
  await authOptions.events.signIn({ user: { email: "a@b.ru" } });
  assert.equal(state.userLookups, lookups);
});

test("сессия подтягивает профиль и флаг админа, jwt запоминает id", async () => {
  state.users.set(
    "admin",
    blank({
      id: "admin",
      email: "rabbitsakh@gmail.com",
      phone: "+79990000000",
      name: "Админ",
      image: "/api/uploads/admin",
    }),
  );
  state.users.set("user", blank({ id: "user", email: "a@b.ru", name: null, phone: null }));

  const adminSession = await authOptions.callbacks.session({
    session: { user: { name: "Черновик", email: "draft@mail.ru" }, expires: "2099-01-01T00:00:00.000Z" },
    token: { id: "admin" },
  });
  assert.equal(adminSession.user?.id, "admin");
  assert.equal(adminSession.user?.email, "rabbitsakh@gmail.com");
  assert.equal(adminSession.user?.phone, "+79990000000");
  assert.equal(adminSession.user?.name, "Админ");
  assert.equal(adminSession.user?.image, "/api/uploads/admin");
  assert.equal(adminSession.user?.isAdmin, true);

  const plain = await authOptions.callbacks.session({
    session: { user: { name: "Черновик", email: "draft@mail.ru" }, expires: "2099-01-01T00:00:00.000Z" },
    token: { id: "user" },
  });
  assert.equal(plain.user?.isAdmin, false);
  assert.equal(plain.user?.email, "a@b.ru");
  assert.equal(plain.user?.name, "Черновик");

  const gone = await authOptions.callbacks.session({
    session: { user: { name: "Черновик", email: "draft@mail.ru" }, expires: "2099-01-01T00:00:00.000Z" },
    token: { id: "gone" },
  });
  assert.equal(gone.user?.id, "gone");
  assert.equal(gone.user?.email, "draft@mail.ru");
  assert.equal(gone.user?.isAdmin, undefined);

  const untouched = { user: { name: "А", email: "a@b.ru" }, expires: "2099-01-01T00:00:00.000Z" };
  const same = await authOptions.callbacks.session({ session: untouched, token: {} });
  assert.equal(same.user?.email, "a@b.ru");
  assert.equal(same.user?.id, undefined);

  const token = await authOptions.callbacks.jwt({ token: { sub: "x" }, user: { id: "u1" } });
  assert.equal(token.id, "u1");
  const kept = await authOptions.callbacks.jwt({ token: { id: "keep" }, user: null });
  assert.equal(kept.id, "keep");
});

test("редирект остаётся на своём сайте и не уходит на чужой адрес", async () => {
  assert.equal(
    await authOptions.callbacks.redirect({ url: "/diary", baseUrl: "http://localhost:3000" }),
    "http://localhost:3000/diary",
  );
  assert.equal(
    await authOptions.callbacks.redirect({
      url: "https://calorievision.ru/login",
      baseUrl: "http://localhost:3000",
    }),
    "https://calorievision.ru/login",
  );
  assert.equal(
    await authOptions.callbacks.redirect({
      url: "https://evil.example/phish",
      baseUrl: "http://localhost:3000",
    }),
    "http://localhost:3000/",
  );
});
