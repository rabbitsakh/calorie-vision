import assert from "node:assert/strict";
import { after, before, test } from "node:test";

process.env.DATABASE_URL ||= "mysql://calorie:password@127.0.0.1:3306/calorie_vision";
process.env.FUNNEL_ANALYTICS = "off";

type UserRow = {
  id: string;
  email: string | null;
  phone: string | null;
  name: string | null;
  image: string | null;
  emailVerified: Date | null;
  phoneVerified: Date | null;
};

const users = new Map<string, UserRow>();
let updates = 0;
let lookups = 0;

function blankUser(partial: Partial<UserRow> & { id: string }): UserRow {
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
  users.clear();
  updates = 0;
  lookups = 0;
}

let extractOAuthPhone: (profile: unknown) => string | null;
let normalizeOAuthEmail: (email: unknown) => string | null;
let findUserForOAuthLink: (identity: { email: string | null; phone: string | null }) => Promise<UserRow | null>;
let syncOAuthIdentityToUser: (
  userId: string,
  identity: { email?: string | null; phone?: string | null; name?: string | null; image?: string | null },
) => Promise<void>;
let disconnect: () => Promise<void> = async () => {};

before(async () => {
  const { prisma } = await import("./prisma.ts");
  disconnect = () => prisma.$disconnect();
  prisma.user.findUnique = (async (args: { where?: { id?: string; email?: string; phone?: string } }) => {
    lookups += 1;
    const where = args?.where ?? {};
    if (where.id) return users.get(where.id) ?? null;
    if (where.email) return [...users.values()].find((row) => row.email === where.email) ?? null;
    if (where.phone) return [...users.values()].find((row) => row.phone === where.phone) ?? null;
    return null;
  }) as typeof prisma.user.findUnique;
  prisma.user.update = (async (args: { where: { id: string }; data: Partial<UserRow> }) => {
    updates += 1;
    const row = users.get(args.where.id);
    if (!row) throw new Error("missing user");
    Object.assign(row, args.data);
    return row;
  }) as typeof prisma.user.update;

  const mod = await import("./oauth-account-link.ts");
  extractOAuthPhone = mod.extractOAuthPhone;
  normalizeOAuthEmail = mod.normalizeOAuthEmail;
  findUserForOAuthLink = mod.findUserForOAuthLink as typeof findUserForOAuthLink;
  syncOAuthIdentityToUser = mod.syncOAuthIdentityToUser;
});

after(async () => {
  await disconnect();
});

test("почта приводится к нижнему регистру, пустое — не почта", () => {
  assert.equal(normalizeOAuthEmail("  A@B.RU "), "a@b.ru");
  assert.equal(normalizeOAuthEmail("   "), null);
  assert.equal(normalizeOAuthEmail(null), null);
  assert.equal(normalizeOAuthEmail(7), null);
});

test("телефон берётся из строки, default_phone и вложенного user", () => {
  assert.equal(extractOAuthPhone(null), null);
  assert.equal(extractOAuthPhone("79991234567"), null);
  assert.equal(extractOAuthPhone({}), null);
  assert.equal(extractOAuthPhone({ phone: "+7 (999) 123-45-67" }), "+79991234567");
  assert.equal(extractOAuthPhone({ phone: "123" }), null);
  assert.equal(extractOAuthPhone({ default_phone: { number: 79991234567 } }), "+79991234567");
  assert.equal(extractOAuthPhone({ default_phone: { number: "89991234567" } }), "+79991234567");
  assert.equal(extractOAuthPhone({ user: { phone: "9991234567" } }), "+79991234567");
  assert.equal(extractOAuthPhone({ default_phone: { number: true } }), null);
  assert.equal(extractOAuthPhone({ phone: "", default_phone: { number: "79991234567" } }), null);
});

test("сначала ищем по почте, потом по телефону", async () => {
  reset();
  users.set("by-email", blankUser({ id: "by-email", email: "a@b.ru" }));
  users.set("by-phone", blankUser({ id: "by-phone", phone: "+79991234567" }));

  const byEmail = await findUserForOAuthLink({ email: "a@b.ru", phone: "+79991234567" });
  assert.equal(byEmail?.id, "by-email");

  const byPhone = await findUserForOAuthLink({ email: "missing@b.ru", phone: "+79991234567" });
  assert.equal(byPhone?.id, "by-phone");

  assert.equal(await findUserForOAuthLink({ email: null, phone: null }), null);
  const before = lookups;
  assert.equal(await findUserForOAuthLink({ email: "", phone: "" }), null);
  assert.equal(lookups, before);
  assert.equal(await findUserForOAuthLink({ email: "no@b.ru", phone: "+70000000000" }), null);
});

test("пустые поля дописываются и не забираются у другого аккаунта", async () => {
  reset();
  users.set("me", blankUser({ id: "me" }));
  users.set("other", blankUser({ id: "other", email: "taken@b.ru", phone: "+79990000000" }));

  await syncOAuthIdentityToUser("missing", { email: "a@b.ru", name: "Никто" });
  assert.equal(updates, 0);

  await syncOAuthIdentityToUser("me", {
    email: "  Taken@B.ru ",
    phone: "89990000000",
    name: "  Олег ",
    image: "https://example.com/oleg.png",
  });
  const me = users.get("me");
  assert.equal(me?.email, null);
  assert.equal(me?.phone, null);
  assert.equal(me?.name, "Олег");
  assert.equal(me?.image, "https://example.com/oleg.png");
  assert.equal(users.get("other")?.email, "taken@b.ru");

  updates = 0;
  await syncOAuthIdentityToUser("me", {
    email: "free@b.ru",
    phone: "+79991234567",
    name: "Другое имя",
    image: "https://example.com/new.png",
  });
  assert.equal(me?.email, "free@b.ru");
  assert.ok(me?.emailVerified instanceof Date);
  assert.equal(me?.phone, "+79991234567");
  assert.ok(me?.phoneVerified instanceof Date);
  assert.equal(me?.name, "Олег");
  assert.equal(me?.image, "https://example.com/oleg.png");
});

test("тот же телефон только подтверждается, чужой телефон не затирает свой", async () => {
  reset();
  users.set(
    "me",
    blankUser({
      id: "me",
      email: "a@b.ru",
      phone: "+79991234567",
      name: "Олег",
      image: "/api/uploads/me",
    }),
  );
  await syncOAuthIdentityToUser("me", {
    email: "other@b.ru",
    phone: "8 (999) 123-45-67",
    name: "",
    image: "https://example.com/new.png",
  });
  const me = users.get("me");
  assert.equal(me?.email, "a@b.ru");
  assert.equal(me?.phone, "+79991234567");
  assert.ok(me?.phoneVerified instanceof Date);
  assert.equal(me?.name, "Олег");
  assert.equal(me?.image, "/api/uploads/me");

  updates = 0;
  me!.phoneVerified = null;
  users.set("other", blankUser({ id: "other", phone: "+79990000000" }));
  await syncOAuthIdentityToUser("me", { phone: "+79990000000", name: "   " });
  assert.equal(me?.phone, "+79991234567");
  assert.equal(me?.phoneVerified, null);
  assert.equal(updates, 0);
});

test("чужой адрес аватара сохраняется как есть, если кэш не скачался", async () => {
  reset();
  users.set("me", blankUser({ id: "me" }));
  const original = globalThis.fetch;
  globalThis.fetch = (async () => new Response("no", { status: 404 })) as typeof fetch;
  try {
    await syncOAuthIdentityToUser("me", {
      image: "https://lh3.googleusercontent.com/a/photo",
    });
  } finally {
    globalThis.fetch = original;
  }
  assert.equal(users.get("me")?.image, "https://lh3.googleusercontent.com/a/photo");
});
