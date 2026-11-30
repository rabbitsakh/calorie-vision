import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { brotliCompressSync, deflateRawSync, deflateSync, gzipSync, zstdCompressSync } from "node:zlib";
import { parseTelegramJwksBody, resolveTelegramUserId } from "./telegram-oidc.ts";

const jwks = { keys: [{ kty: "OKP", kid: "telegram-test", crv: "Ed25519", x: "abc" }] };
const jwksJson = JSON.stringify(jwks);

describe("resolveTelegramUserId", () => {
  it("prefers numeric id claim over sub", () => {
    assert.equal(resolveTelegramUserId({ id: 987654321, sub: "opaque-sub" }), "987654321");
  });

  it("uses numeric sub when id is missing", () => {
    assert.equal(resolveTelegramUserId({ sub: "123456789" }), "123456789");
  });
});

describe("parseTelegramJwksBody", () => {
  it("parses plain JSON", () => {
    assert.equal(parseTelegramJwksBody(Buffer.from(jwksJson)).keys[0]?.kid, "telegram-test");
  });

  it("inflates gzip, including a second layer from a proxy", () => {
    const once = gzipSync(Buffer.from(jwksJson));
    const twice = gzipSync(once);
    assert.equal(parseTelegramJwksBody(once).keys[0]?.kid, "telegram-test");
    assert.equal(parseTelegramJwksBody(twice).keys[0]?.kid, "telegram-test");
  });

  it("inflates zlib, raw deflate, brotli and zstd", () => {
    const bodies = [
      deflateSync(Buffer.from(jwksJson)),
      deflateRawSync(Buffer.from(jwksJson)),
      brotliCompressSync(Buffer.from(jwksJson)),
      zstdCompressSync(Buffer.from(jwksJson)),
    ];
    for (const body of bodies) {
      assert.equal(parseTelegramJwksBody(body).keys[0]?.kid, "telegram-test");
    }
  });

  it("rejects binary garbage with a readable error and no raw bytes", () => {
    const garbage = Buffer.from([0x1f, 0x8b, 0x00, 0xff, 0x00, 0x01, 0x02]);
    assert.throws(
      () => parseTelegramJwksBody(garbage),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /^TELEGRAM_JWKS_JSON:ответ Telegram не JSON: сжатое или бинарное тело \(7 байт\)$/);
        assert.equal([...error.message].every((char) => char.charCodeAt(0) >= 32), true);
        return true;
      },
    );
  });

  it("names an empty body instead of calling it compressed", () => {
    assert.throws(
      () => parseTelegramJwksBody(Buffer.alloc(0)),
      /TELEGRAM_JWKS_JSON:ответ Telegram не JSON: пустое тело/,
    );
  });

  it("keeps a short text snippet when the body is not JSON", () => {
    const html = Buffer.from("<html><body>bad gateway</body></html>");
    assert.throws(
      () => parseTelegramJwksBody(html),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /^TELEGRAM_JWKS_JSON:ответ Telegram не JSON: <html><body>bad gateway<\/body><\/html>$/);
        return true;
      },
    );
  });
});
