import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";

process.env.DATABASE_URL ||= "mysql://calorie:password@127.0.0.1:3306/calorie_vision";
process.env.FUNNEL_ANALYTICS = "off";

const uploadRoot = mkdtempSync(path.join(os.tmpdir(), "cv-account-delete-"));
process.env.UPLOAD_DIR = path.relative(process.cwd(), uploadRoot);

type UserRow = {
  id: string;
  email: string | null;
  phone: string | null;
  image: string | null;
};

const state: {
  user: UserRow | null;
  meals: Array<{ imagePath: string | null }>;
  ops: string[];
  foodWhere: unknown;
  tokenWhere: unknown;
  userWhere: unknown;
  mealWhere: unknown;
  failDelete: boolean;
} = {
  user: null,
  meals: [],
  ops: [],
  foodWhere: null,
  tokenWhere: null,
  userWhere: null,
  mealWhere: null,
  failDelete: false,
};

let deleteUserAccount: (userId: string) => Promise<void>;
let deleteUploadFiles: (id: string) => Promise<void>;
let confirm: string;
let disconnect: () => Promise<void> = async () => {};

before(async () => {
  const { prisma } = await import("./prisma.ts");
  disconnect = () => prisma.$disconnect();

  prisma.user.findUnique = (async () => state.user) as typeof prisma.user.findUnique;
  prisma.mealEntry.findMany = (async (args: unknown) => {
    state.mealWhere = args;
    return state.meals;
  }) as typeof prisma.mealEntry.findMany;
  prisma.$transaction = (async (fn: (tx: {
    foodCorrection: { deleteMany: (args: unknown) => Promise<void> };
    verificationToken: { deleteMany: (args: unknown) => Promise<void> };
    user: { delete: (args: unknown) => Promise<void> };
  }) => Promise<void>) => {
    state.ops.push("transaction");
    return fn({
      foodCorrection: {
        deleteMany: async (args: unknown) => {
          state.ops.push("food");
          state.foodWhere = args;
        },
      },
      verificationToken: {
        deleteMany: async (args: unknown) => {
          state.ops.push("token");
          state.tokenWhere = args;
        },
      },
      user: {
        delete: async (args: unknown) => {
          state.ops.push("user");
          state.userWhere = args;
          if (state.failDelete) throw new Error("db down");
        },
      },
    });
  }) as typeof prisma.$transaction;

  const mod = await import("./account-delete.ts");
  deleteUserAccount = mod.deleteUserAccount;
  deleteUploadFiles = mod.deleteUploadFiles;
  confirm = mod.ACCOUNT_DELETE_CONFIRM;
});

after(async () => {
  await rm(uploadRoot, { recursive: true, force: true });
  await disconnect();
});

async function resetUploads(): Promise<void> {
  await rm(uploadRoot, { recursive: true, force: true });
  await mkdir(uploadRoot, { recursive: true });
}

function resetState(): void {
  state.user = {
    id: "user-1",
    email: "a@b.ru",
    phone: "+79991234567",
    image: "/api/uploads/avatar1",
  };
  state.meals = [{ imagePath: "/uploads/meal2.jpg" }, { imagePath: null }, { imagePath: "https://cdn.example/x.png" }];
  state.ops = [];
  state.foodWhere = null;
  state.tokenWhere = null;
  state.userWhere = null;
  state.mealWhere = null;
  state.failDelete = false;
}

test("подтверждение удаления — слово DELETE", () => {
  assert.equal(confirm, "DELETE");
});

test("удаление стирает поправки, токены, пользователя и только его файлы", async () => {
  resetState();
  await resetUploads();
  await writeFile(path.join(uploadRoot, "avatar1"), "a");
  await writeFile(path.join(uploadRoot, "avatar1.owner"), "owner");
  await writeFile(path.join(uploadRoot, "avatar1.webp"), "img");
  await writeFile(path.join(uploadRoot, "avatar12.jpg"), "чужой");
  await writeFile(path.join(uploadRoot, "meal2.jpg"), "meal");
  await writeFile(path.join(uploadRoot, "meal2.owner"), "owner");
  await writeFile(path.join(uploadRoot, "meal2.png"), "thumb");
  await writeFile(path.join(uploadRoot, "keep-me.txt"), "keep");

  await deleteUserAccount("user-1");

  assert.deepEqual(state.ops, ["transaction", "food", "token", "user"]);
  assert.deepEqual(state.foodWhere, { where: { userId: "user-1" } });
  assert.deepEqual(state.tokenWhere, {
    where: { identifier: { in: ["a@b.ru", "+79991234567"] } },
  });
  assert.deepEqual(state.userWhere, { where: { id: "user-1" } });
  assert.deepEqual(state.mealWhere, {
    where: { userId: "user-1", imagePath: { not: null } },
    select: { imagePath: true },
  });
  const left = (await readdir(uploadRoot)).sort();
  assert.deepEqual(left, ["avatar12.jpg", "keep-me.txt"]);
  assert.equal(await readFile(path.join(uploadRoot, "keep-me.txt"), "utf8"), "keep");
});

test("без почты и телефона токены не трогаем, пустые строки тоже", async () => {
  resetState();
  state.user = { id: "user-1", email: "  ", phone: null, image: null };
  state.meals = [];
  await deleteUserAccount("user-1");
  assert.deepEqual(state.ops, ["transaction", "food", "user"]);
  assert.equal(state.tokenWhere, null);
});

test("нет пользователя — ничего не удаляем", async () => {
  resetState();
  state.user = null;
  await assert.rejects(() => deleteUserAccount("missing"), /USER_NOT_FOUND/);
  assert.deepEqual(state.ops, []);
  assert.equal(state.mealWhere, null);
});

test("сбой базы не удаляет уже лежащие фото", async () => {
  resetState();
  await resetUploads();
  await writeFile(path.join(uploadRoot, "avatar1"), "a");
  state.failDelete = true;
  await assert.rejects(() => deleteUserAccount("user-1"), /db down/);
  assert.equal(await readFile(path.join(uploadRoot, "avatar1"), "utf8"), "a");
  assert.deepEqual(state.ops, ["transaction", "food", "token", "user"]);
});

test("id с путём, пустой id и отсутствующая папка не удаляют чужие файлы", async () => {
  await resetUploads();
  await writeFile(path.join(uploadRoot, "secret.txt"), "secret");
  await deleteUploadFiles("../secret.txt");
  await deleteUploadFiles("..");
  await deleteUploadFiles("a/b");
  await deleteUploadFiles("");
  await deleteUploadFiles("   ");
  assert.deepEqual(await readdir(uploadRoot), ["secret.txt"]);
  assert.equal(await readFile(path.join(uploadRoot, "secret.txt"), "utf8"), "secret");
  await deleteUploadFiles("secret.txt");
  assert.deepEqual(await readdir(uploadRoot), []);

  await rm(uploadRoot, { recursive: true, force: true });
  await deleteUploadFiles("avatar1");
  await mkdir(uploadRoot, { recursive: true });
});
