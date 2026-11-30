import { createHash, randomBytes } from "crypto";
import {
  brotliDecompressSync,
  gunzipSync,
  inflateRawSync,
  inflateSync,
  zstdDecompressSync,
} from "node:zlib";
import {
  createLocalJWKSet,
  jwtVerify,
  type JSONWebKeySet,
  type JWTVerifyGetKey,
} from "jose";
import { fetchTelegramHttps, preferTelegramIpv4 } from "@/lib/telegram-net";

const TELEGRAM_ISSUER = "https://oauth.telegram.org";
const TELEGRAM_JWKS_URL = "https://oauth.telegram.org/.well-known/jwks.json";
const TELEGRAM_AUTH_URL = "https://oauth.telegram.org/auth";
const TELEGRAM_TOKEN_URL = "https://oauth.telegram.org/token";

let jwks: JWTVerifyGetKey | null = null;
let jwksFetchedAt = 0;
const JWKS_TTL_MS = 60 * 60 * 1000;

const MAX_COMPRESSED_BODY = 256 * 1024;
const MAX_INFLATED_BODY = 1024 * 1024;

function inflateOnce(bytes: Buffer, inflate: (input: Buffer) => Buffer): Buffer | null {
  if (bytes.length === 0 || bytes.length > MAX_COMPRESSED_BODY) return null;
  try {
    const out = inflate(bytes);
    if (out.length === 0 || out.length > MAX_INFLATED_BODY) return null;
    return out;
  } catch {
    return null;
  }
}

/** gzip / zlib / zstd by magic. A proxy may compress the JWKS body and drop Content-Encoding. */
function inflateByMagic(bytes: Buffer): Buffer | null {
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    return inflateOnce(bytes, gunzipSync);
  }
  if (
    bytes.length >= 2 &&
    bytes[0] === 0x78 &&
    (bytes[1] === 0x01 || bytes[1] === 0x5e || bytes[1] === 0x9c || bytes[1] === 0xda)
  ) {
    return inflateOnce(bytes, inflateSync);
  }
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x28 &&
    bytes[1] === 0xb5 &&
    bytes[2] === 0x2f &&
    bytes[3] === 0xfd
  ) {
    return inflateOnce(bytes, zstdDecompressSync);
  }
  return null;
}

function looksLikeJsonText(bytes: Buffer): boolean {
  const start = bytes.toString("utf8").trimStart();
  return start.startsWith("{") || start.startsWith("[");
}

function unwrapCompressed(bytes: Buffer): Buffer {
  let current = bytes;
  for (let layer = 0; layer < 2; layer += 1) {
    const next = inflateByMagic(current);
    if (!next) break;
    current = next;
  }
  if (looksLikeJsonText(current)) return current;
  const brotli = inflateOnce(current, brotliDecompressSync);
  if (brotli && looksLikeJsonText(brotli)) return brotli;
  const raw = inflateOnce(current, inflateRawSync);
  if (raw && looksLikeJsonText(raw)) return raw;
  return current;
}

function decodeTelegramHttpBody(bytes: Buffer): string {
  return unwrapCompressed(bytes).toString("utf8");
}

function readableSnippet(raw: string, max = 80): string {
  return raw
    .replace(/^\uFEFF/, "")
    .replace(/[^\t\n\r\x20-\x7E\u0400-\u04FF]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function bodyLooksCompressed(bytes: Buffer): boolean {
  return (
    (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) ||
    (bytes.length >= 4 &&
      bytes[0] === 0x28 &&
      bytes[1] === 0xb5 &&
      bytes[2] === 0x2f &&
      bytes[3] === 0xfd)
  );
}

function telegramJwksJsonError(original: Buffer, decoded: string): Error {
  const snippet = readableSnippet(decoded);
  const detail =
    original.length === 0
      ? "ответ Telegram не JSON: пустое тело"
      : snippet.length >= 8 && !bodyLooksCompressed(original)
        ? `ответ Telegram не JSON: ${snippet}`
        : `ответ Telegram не JSON: сжатое или бинарное тело (${original.length} байт)`;
  return new Error(`TELEGRAM_JWKS_JSON:${detail}`);
}

/**
 * Parse a Telegram JWKS body. Proxies sometimes return gzip/deflate/br without
 * a usable Content-Encoding; those bytes are inflated before JSON.parse.
 * Throws TELEGRAM_JWKS_JSON with a readable detail, never a binary snippet.
 */
export function parseTelegramJwksBody(input: Uint8Array): JSONWebKeySet {
  const original = Buffer.from(input);
  const decoded = decodeTelegramHttpBody(original).replace(/^\uFEFF/, "").trim();
  try {
    return JSON.parse(decoded) as JSONWebKeySet;
  } catch {
    throw telegramJwksJsonError(original, decoded);
  }
}

/** One JWKS download. Asks for an uncompressed body, then inflates if needed. */
async function fetchTelegramJwksDocument(): Promise<JSONWebKeySet> {
  const response = await fetchTelegramHttps(TELEGRAM_JWKS_URL, {
    method: "GET",
    headers: {
      Accept: "application/json",
      "Accept-Encoding": "identity",
    },
  });
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!response.ok) {
    const snippet =
      readableSnippet(decodeTelegramHttpBody(Buffer.from(bytes))) || `HTTP ${response.status}`;
    throw new Error(`TELEGRAM_JWKS_HTTP_${response.status}:${snippet}`);
  }
  return parseTelegramJwksBody(bytes);
}

/** Load JWKS via fetchTelegramHttps so TELEGRAM_HTTPS_PROXY / curl --ipv4 apply.
 *  A body that is not JSON is fetched once more and is never cached.
 */
async function getTelegramJwks(): Promise<JWTVerifyGetKey> {
  preferTelegramIpv4();
  if (jwks && Date.now() - jwksFetchedAt < JWKS_TTL_MS) {
    return jwks;
  }

  let lastJsonError: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const json = await fetchTelegramJwksDocument();
      if (!json?.keys?.length) {
        throw new Error("TELEGRAM_JWKS_EMPTY");
      }
      jwks = createLocalJWKSet(json);
      jwksFetchedAt = Date.now();
      return jwks;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!message.startsWith("TELEGRAM_JWKS_JSON:") || attempt === 1) {
        throw error;
      }
      lastJsonError = error instanceof Error ? error : new Error(message);
    }
  }

  throw lastJsonError ?? new Error("TELEGRAM_JWKS_JSON:ответ Telegram не JSON");
}

export type TelegramOidcClaims = {
  sub: string;
  id?: number | string;
  name?: string;
  given_name?: string;
  family_name?: string;
  preferred_username?: string;
  picture?: string;
  phone_number?: string;
  phone_number_verified?: boolean;
  iat?: number;
  exp?: number;
};

export function getTelegramOidcClientId(): string | null {
  const explicit = process.env.TELEGRAM_CLIENT_ID?.trim();
  if (explicit) {
    return explicit;
  }
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "";
  if (!token.includes(":")) {
    return null;
  }
  const botId = token.slice(0, token.indexOf(":"));
  return /^\d+$/.test(botId) ? botId : null;
}

export function getTelegramOidcClientSecret(): string | null {
  return process.env.TELEGRAM_CLIENT_SECRET?.trim() || null;
}

/** OIDC with phone requires Client Secret from BotFather → Login Widget. */
export function isTelegramOidcConfigured(): boolean {
  return Boolean(getTelegramOidcClientId() && getTelegramOidcClientSecret());
}

export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export function createOidcState(): string {
  return randomBytes(24).toString("base64url");
}

export function buildTelegramOidcAuthorizeUrl(input: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
  requestPhone?: boolean;
}): string {
  const scope = input.requestPhone ? "openid profile phone" : "openid profile";
  const url = new URL(TELEGRAM_AUTH_URL);
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", scope);
  url.searchParams.set("state", input.state);
  url.searchParams.set("code_challenge", input.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("lang", "ru");
  return url.toString();
}

function audienceMatches(aud: unknown, clientId: string): boolean {
  const expected = String(clientId);
  if (typeof aud === "string" || typeof aud === "number") {
    return String(aud) === expected;
  }
  if (Array.isArray(aud)) {
    return aud.some((value) => String(value) === expected);
  }
  return false;
}

/** Prefer Telegram numeric user id when present; otherwise a numeric `sub`. */
export function resolveTelegramUserId(claims: Pick<TelegramOidcClaims, "id" | "sub">): string {
  if (claims.id !== undefined && claims.id !== null && String(claims.id).trim()) {
    return String(claims.id);
  }
  const sub = String(claims.sub);
  if (/^\d+$/.test(sub)) {
    return sub;
  }
  // Some Telegram tokens nest the user id after a prefix — keep digits-only tail if obvious.
  const digits = sub.match(/(\d{5,})$/);
  if (digits?.[1]) {
    return digits[1];
  }
  return sub;
}

export async function exchangeTelegramOidcCode(input: {
  code: string;
  redirectUri: string;
  codeVerifier: string;
  clientId: string;
  clientSecret: string;
}): Promise<{ id_token: string }> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: input.code,
    redirect_uri: input.redirectUri,
    client_id: input.clientId,
    code_verifier: input.codeVerifier,
  });

  // Prefer Basic auth (Telegram default); fall back to client_secret_post.
  const attempts: Array<Record<string, string>> = [
    {
      Authorization: `Basic ${Buffer.from(`${input.clientId}:${input.clientSecret}`).toString("base64")}`,
    },
    {},
  ];

  let lastError = "TELEGRAM_TOKEN_EXCHANGE_FAILED";

  for (const [index, extraHeaders] of attempts.entries()) {
    const attemptBody = new URLSearchParams(body);
    if (index === 1) {
      attemptBody.set("client_secret", input.clientSecret);
    }

    const response = await fetchTelegramHttps(TELEGRAM_TOKEN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        ...extraHeaders,
      },
      body: attemptBody,
      cache: "no-store",
    });

    const raw = await response.text();
    let json: {
      id_token?: string;
      error?: string;
      error_description?: string;
    };
    try {
      json = JSON.parse(raw) as {
        id_token?: string;
        error?: string;
        error_description?: string;
      };
    } catch {
      throw new Error(`TELEGRAM_TOKEN_JSON_${response.status}:${raw.slice(0, 80)}`);
    }

    if (response.ok && json.id_token) {
      return { id_token: json.id_token };
    }

    lastError = json.error_description || json.error || `TELEGRAM_TOKEN_EXCHANGE_FAILED_${response.status}`;
    // invalid_client on Basic → try POST secret; otherwise stop.
    if (index === 0 && json.error && json.error !== "invalid_client") {
      break;
    }
  }

  throw new Error(lastError);
}

export async function verifyTelegramIdToken(
  idToken: string,
  clientId: string,
): Promise<TelegramOidcClaims> {
  // Don't pass `audience` to jose — Telegram may emit numeric `aud`, which fails strict string checks.
  const { payload } = await jwtVerify(idToken, await getTelegramJwks(), {
    issuer: TELEGRAM_ISSUER,
    clockTolerance: 60,
  });

  if (!audienceMatches(payload.aud, clientId)) {
    throw new Error(`TELEGRAM_ID_TOKEN_BAD_AUD:${String(payload.aud)}`);
  }

  const sub = payload.sub;
  if (!sub) {
    throw new Error("TELEGRAM_ID_TOKEN_MISSING_SUB");
  }

  return {
    sub,
    id: (payload.id as number | string | undefined) ?? undefined,
    name: typeof payload.name === "string" ? payload.name : undefined,
    given_name: typeof payload.given_name === "string" ? payload.given_name : undefined,
    family_name: typeof payload.family_name === "string" ? payload.family_name : undefined,
    preferred_username:
      typeof payload.preferred_username === "string" ? payload.preferred_username : undefined,
    picture: typeof payload.picture === "string" ? payload.picture : undefined,
    phone_number: typeof payload.phone_number === "string" ? payload.phone_number : undefined,
    phone_number_verified: Boolean(payload.phone_number_verified),
    iat: typeof payload.iat === "number" ? payload.iat : undefined,
    exp: typeof payload.exp === "number" ? payload.exp : undefined,
  };
}

export function claimsToTelegramAuthFields(claims: TelegramOidcClaims): {
  id: string;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  phone_number?: string;
  phone_number_verified?: boolean;
} {
  const full = claims.name?.trim() || "";
  const given = claims.given_name?.trim();
  const family = claims.family_name?.trim();
  let first = given;
  let last = family;
  if (!first && full) {
    const parts = full.split(/\s+/);
    first = parts[0];
    last = parts.slice(1).join(" ") || undefined;
  }

  return {
    id: resolveTelegramUserId(claims),
    first_name: first || undefined,
    last_name: last || undefined,
    username: claims.preferred_username || undefined,
    photo_url: claims.picture || undefined,
    phone_number: claims.phone_number,
    phone_number_verified: claims.phone_number_verified,
  };
}
