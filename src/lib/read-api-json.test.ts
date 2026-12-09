import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  friendlyError,
  humanizeClientFetchError,
  messageForApiHttpStatus,
  OFFLINE_SHOW_LATER,
  readApiJson,
} from "./read-api-json.ts";

describe("messageForApiHttpStatus", () => {
  it("maps gateway and rate-limit statuses", () => {
    assert.match(messageForApiHttpStatus(504), /не успел обработать/);
    assert.match(messageForApiHttpStatus(429), /минуты/);
    assert.match(messageForApiHttpStatus(413), /слишком большое/i);
  });

  it("detects HTML error pages", () => {
    assert.match(
      messageForApiHttpStatus(200, "<!DOCTYPE html><html><body>502</body></html>"),
      /ответ сервера/,
    );
  });
});

describe("humanizeClientFetchError", () => {
  it("hides Safari JSON pattern noise", () => {
    assert.match(
      humanizeClientFetchError(
        new Error("The string did not match the expected pattern."),
        "fallback",
      ),
      /ответ сервера/,
    );
  });

  it("maps Safari Load failed and Failed to fetch", () => {
    assert.match(
      humanizeClientFetchError(new Error("Load failed"), "fallback"),
      /связаться с сервером/,
    );
    assert.match(
      humanizeClientFetchError(new Error("Failed to fetch"), "fallback"),
      /связаться с сервером/,
    );
  });

  it("keeps useful Russian API errors", () => {
    assert.equal(
      humanizeClientFetchError(new Error("Фото не найдено"), "fallback"),
      "Фото не найдено",
    );
  });

  it("не показывает английский err.message", () => {
    assert.equal(friendlyError(new Error("Unexpected token <"), "Ошибка"), "Не удалось получить ответ сервера. Попробуйте ещё раз.");
    assert.equal(friendlyError(new Error("Unauthorized"), "Ошибка"), "Сессия истекла — войдите снова.");
    assert.equal(friendlyError(new Error("Internal Server Error"), "Ошибка"), "Сервер сейчас не отвечает. Попробуйте ещё раз.");
    assert.equal(friendlyError(new Error("The operation timed out"), "Ошибка"), "Сервер не ответил вовремя. Попробуйте ещё раз.");
    assert.equal(friendlyError(new Error("Something exploded"), "Ошибка загрузки"), "Ошибка загрузки");
    assert.equal(
      friendlyError(new TypeError("Failed to fetch"), "Ошибка", OFFLINE_SHOW_LATER),
      OFFLINE_SHOW_LATER,
    );
  });
});

describe("readApiJson", () => {
  it("parses JSON bodies", async () => {
    const response = new Response(JSON.stringify({ error: "ok" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
    const data = await readApiJson<{ error?: string }>(response);
    assert.equal(data.error, "ok");
  });

  it("throws a Russian message for empty and HTML bodies", async () => {
    await assert.rejects(
      () => readApiJson(new Response("", { status: 504 })),
      /не успел обработать/,
    );
    await assert.rejects(
      () =>
        readApiJson(
          new Response("<html>timeout</html>", {
            status: 502,
            headers: { "Content-Type": "text/html" },
          }),
        ),
      /не успел обработать|ответ сервера|временно/,
    );
  });
});
