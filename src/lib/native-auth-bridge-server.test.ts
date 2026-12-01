import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { afterEach, test } from "node:test";
import { NATIVE_BRIDGE_MAX_AGE_SEC } from "./native-auth-bridge.ts";
import {
  CAPACITOR_RESUME_MAX_AGE_SEC,
  createCapacitorResumeToken,
  createNativeBridgeToken,
  verifyCapacitorResumeToken,
  verifyNativeBridgeToken,
} from "./native-auth-bridge-server.ts";

const SECRET = "test-secret-native-bridge-p7";
const saved: { next?: string; auth?: string } = {};

function rememberSecrets(): void {
  saved.next = process.env.NEXTAUTH_SECRET;
  saved.auth = process.env.AUTH_SECRET;
}

function restoreSecrets(): void {
  if (saved.next === undefined) delete process.env.NEXTAUTH_SECRET;
  else process.env.NEXTAUTH_SECRET = saved.next;
  if (saved.auth === undefined) delete process.env.AUTH_SECRET;
  else process.env.AUTH_SECRET = saved.auth;
}

function useSecret(next: string | undefined, auth?: string): void {
  if (next === undefined) delete process.env.NEXTAUTH_SECRET;
  else process.env.NEXTAUTH_SECRET = next;
  if (auth === undefined) delete process.env.AUTH_SECRET;
  else process.env.AUTH_SECRET = auth;
}

function b64url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function sign(data: { u?: string; e?: number; p?: string }, secret: string): string {
  const payload = b64url(JSON.stringify(data));
  const sig = createHmac("sha256", secret).update(payload).digest();
  return `${payload}.${b64url(sig)}`;
}

function readPayload(token: string): { u?: string; e?: number; p?: string } {
  const [payload] = token.split(".");
  assert.ok(payload);
  const pad = payload.length % 4 === 0 ? "" : "=".repeat(4 - (payload.length % 4));
  const normalized = payload.replace(/-/g, "+").replace(/_/g, "/") + pad;
  return JSON.parse(Buffer.from(normalized, "base64").toString("utf8")) as {
    u?: string;
    e?: number;
    p?: string;
  };
}

afterEach(() => {
  restoreSecrets();
});

test("oauth-мост и резюме APK не подменяют друг друга и живут свой срок", async () => {
  rememberSecrets();
  useSecret(SECRET);
  const now = Math.floor(Date.now() / 1000);
  const oauth = await createNativeBridgeToken("user-42");
  const resume = await createCapacitorResumeToken("user-42");

  assert.equal(await verifyNativeBridgeToken(oauth), "user-42");
  assert.equal(await verifyCapacitorResumeToken(resume), "user-42");
  assert.equal(await verifyNativeBridgeToken(resume), null);
  assert.equal(await verifyCapacitorResumeToken(oauth), null);
  assert.equal(await verifyNativeBridgeToken(""), null);
  assert.equal(await verifyNativeBridgeToken("only-one-part"), null);
  assert.equal(await verifyCapacitorResumeToken("a.b.c"), null);

  const oauthPayload = readPayload(oauth);
  const resumePayload = readPayload(resume);
  assert.equal(oauthPayload.u, "user-42");
  assert.equal(oauthPayload.p, "oauth");
  assert.equal(resumePayload.p, "resume");
  assert.ok(Math.abs((oauthPayload.e ?? 0) - (now + NATIVE_BRIDGE_MAX_AGE_SEC)) <= 2);
  assert.ok(Math.abs((resumePayload.e ?? 0) - (now + CAPACITOR_RESUME_MAX_AGE_SEC)) <= 2);
  assert.equal(CAPACITOR_RESUME_MAX_AGE_SEC, 30 * 24 * 60 * 60);
});

test("просроченный токен и подпись с другим секретом не принимаются", async () => {
  rememberSecrets();
  useSecret(SECRET);
  const realNow = Date.now;
  const start = Date.parse("2026-06-01T00:00:00.000Z");
  try {
    Date.now = () => start;
    const oauth = await createNativeBridgeToken("user-7");
    const resume = await createCapacitorResumeToken("user-7");

    Date.now = () => start + (NATIVE_BRIDGE_MAX_AGE_SEC - 1) * 1000;
    assert.equal(await verifyNativeBridgeToken(oauth), "user-7");
    Date.now = () => start + (NATIVE_BRIDGE_MAX_AGE_SEC + 1) * 1000;
    assert.equal(await verifyNativeBridgeToken(oauth), null);

    Date.now = () => start + (CAPACITOR_RESUME_MAX_AGE_SEC + 5) * 1000;
    assert.equal(await verifyCapacitorResumeToken(resume), null);
  } finally {
    Date.now = realNow;
  }

  const token = await createNativeBridgeToken("user-7");
  const [payload, sig] = token.split(".");
  assert.ok(payload && sig);
  // Последний символ base64url подписи кодирует лишние биты: A и B
  // иногда дают одни и те же байты, и проверка случайно проходит.
  const flipFirst = (part: string) => {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    const index = alphabet.indexOf(part[0] ?? "A");
    const next = alphabet[(index + 1) % alphabet.length] ?? "B";
    return next + part.slice(1);
  };
  const flippedPayload = flipFirst(payload);
  const flippedSig = flipFirst(sig);
  assert.equal(await verifyNativeBridgeToken(`${flippedPayload}.${sig}`), null);
  assert.equal(await verifyNativeBridgeToken(`${payload}.${flippedSig}`), null);
  assert.equal(await verifyNativeBridgeToken(`${payload}.${sig}x`), null);

  useSecret("another-secret-value");
  assert.equal(await verifyNativeBridgeToken(token), null);
  useSecret(SECRET);
  assert.equal(await verifyNativeBridgeToken(token), "user-7");
});

test("старый токен без назначения остаётся oauth-передачей, пустой пользователь — нет", async () => {
  rememberSecrets();
  useSecret(SECRET);
  const exp = Math.floor(Date.now() / 1000) + 60;
  const legacy = sign({ u: "user-old", e: exp }, SECRET);
  assert.equal(await verifyNativeBridgeToken(legacy), "user-old");
  assert.equal(await verifyCapacitorResumeToken(legacy), null);

  const blank = sign({ u: "", e: exp, p: "oauth" }, SECRET);
  assert.equal(await verifyNativeBridgeToken(blank), null);
  const noUser = sign({ e: exp, p: "resume" }, SECRET);
  assert.equal(await verifyCapacitorResumeToken(noUser), null);
});

test("секрет берётся из AUTH_SECRET, а без обоих секретов мост не выпускает токен", async () => {
  rememberSecrets();
  useSecret(undefined, "auth-secret-fallback-p7");
  const token = await createNativeBridgeToken("user-auth");
  assert.equal(await verifyNativeBridgeToken(token), "user-auth");

  useSecret(undefined, undefined);
  await assert.rejects(
    () => createNativeBridgeToken("user-auth"),
    /NEXTAUTH_SECRET is required/,
  );
  assert.equal(await verifyNativeBridgeToken(token), null);
  assert.equal(await verifyCapacitorResumeToken(token), null);
});
