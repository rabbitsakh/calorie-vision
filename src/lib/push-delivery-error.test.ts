import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import {
  describePushDeliveryFailure,
  isGoneNativePush,
  isGonePushStatus,
  isNativePushEndpoint,
  pushFailureReason,
  pushHttpStatusCode,
  pushLogUserRef,
} from "./push-delivery-error.ts";

const USER_ID = "cm8userCuidThatMustNotLeakIntoLogs";
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/super-secret-token";
const NATIVE_TOKEN = "android-native-token-must-not-leak";

function webPushError(statusCode: number, message = "Received unexpected response code") {
  return {
    name: "WebPushError",
    message,
    statusCode,
    endpoint: ENDPOINT,
    body: "expired token=abc endpoint secret",
    headers: { authorization: "Bearer vapid-secret" },
  };
}

test("statusCode читается из ошибки web-push, а не из текста", () => {
  const error = webPushError(410);
  assert.equal(pushHttpStatusCode(error), 410);
  assert.equal(error.message.includes("410"), false);
});

test("404 и 410 снимают подписку, остальные коды нет", () => {
  assert.equal(isGonePushStatus(404), true);
  assert.equal(isGonePushStatus(410), true);
  for (const code of [400, 401, 403, 413, 429, 500, 503]) {
    const failure = describePushDeliveryFailure(webPushError(code), {
      userId: USER_ID,
      kind: "unlogged_dinner",
      endpoint: ENDPOINT,
    });
    assert.equal(failure.statusCode, code);
    assert.equal(failure.dropSubscription, false);
    assert.match(failure.logLine, new RegExp(`status=${code}`));
  }
});

test("лог cron содержит statusCode и не содержит токен, endpoint и id", () => {
  const failure = describePushDeliveryFailure(webPushError(410), {
    userId: USER_ID,
    kind: "unlogged_dinner",
    endpoint: ENDPOINT,
  });
  const expectedRef = createHash("sha256").update(USER_ID).digest("hex").slice(0, 8);
  assert.equal(failure.dropSubscription, true);
  assert.equal(failure.logLine, `user=${expectedRef} kind=unlogged_dinner status=410`);
  assert.equal(pushLogUserRef(USER_ID), expectedRef);
  assert.equal(failure.logLine.includes(USER_ID), false);
  assert.equal(failure.logLine.includes(ENDPOINT), false);
  assert.equal(failure.logLine.includes("super-secret"), false);
  assert.equal(failure.logLine.includes("vapid-secret"), false);
  assert.equal(failure.logLine.includes("token=abc"), false);
  assert.equal(failure.logLine.includes("Received unexpected"), false);
});

test("таймаут без statusCode пишет причину и подписку не удаляет", () => {
  const error = new Error("connect timeout after 4100ms https://fcm.googleapis.com/fcm/send/secret");
  const failure = describePushDeliveryFailure(error, {
    userId: USER_ID,
    kind: "water",
    endpoint: ENDPOINT,
  });
  assert.equal(failure.statusCode, null);
  assert.equal(failure.dropSubscription, false);
  assert.equal(pushFailureReason(error), "timeout");
  assert.match(failure.logLine, /status=timeout/);
  assert.equal(failure.logLine.includes("unknown"), false);
  assert.equal(failure.logLine.includes("fcm"), false);
  assert.equal(failure.logLine.includes("secret"), false);
  assert.equal(failure.logLine.includes(USER_ID), false);
});

test("обрыв сети без HTTP-кода пишет network, а не unknown", () => {
  const error = Object.assign(new Error("socket hang up"), { code: "ECONNRESET" });
  const failure = describePushDeliveryFailure(error, { userId: USER_ID, kind: "gym" });
  assert.equal(failure.dropSubscription, false);
  assert.equal(failure.logLine.endsWith("status=network"), true);
  assert.equal(failure.logLine.includes("unknown"), false);
});

test("Socket timeout от web-push — это timeout", () => {
  const error = new Error("Socket timeout");
  assert.equal(pushFailureReason(error), "timeout");
  const failure = describePushDeliveryFailure(error, { userId: USER_ID, kind: "gym" });
  assert.equal(failure.logLine.includes("status=timeout"), true);
  assert.equal(failure.dropSubscription, false);
});

test("число 410 в тексте ошибки без statusCode подписку не удаляет", () => {
  const error = new Error("connect timeout after 4100ms https://fcm.googleapis.com/fcm/send/secret");
  const failure = describePushDeliveryFailure(error, { userId: USER_ID, kind: "water" });
  assert.equal(failure.statusCode, null);
  assert.equal(failure.dropSubscription, false);
});

test("строковый statusCode 404 считается кодом удаления", () => {
  const failure = describePushDeliveryFailure(
    { message: "Received unexpected response code", statusCode: "404" },
    { userId: USER_ID },
  );
  assert.equal(failure.statusCode, 404);
  assert.equal(failure.dropSubscription, true);
  assert.match(failure.logLine, /^user=[0-9a-f]{8} status=404$/);
});

test("нативный Android-токен снимается по UNREGISTERED, web-endpoint — нет", () => {
  assert.equal(isNativePushEndpoint(NATIVE_TOKEN), true);
  assert.equal(isNativePushEndpoint(ENDPOINT), false);
  const nativeError = {
    message: "Requested entity was not found.",
    code: "UNREGISTERED",
    statusCode: 404,
  };
  assert.equal(isGoneNativePush(nativeError, NATIVE_TOKEN), true);
  const nativeFailure = describePushDeliveryFailure(nativeError, {
    userId: USER_ID,
    endpoint: NATIVE_TOKEN,
  });
  assert.equal(nativeFailure.dropSubscription, true);
  assert.equal(nativeFailure.logLine.includes(NATIVE_TOKEN), false);

  const webUnregistered = describePushDeliveryFailure(
    { message: "upstream", statusCode: 400, body: "UNREGISTERED" },
    { userId: USER_ID, endpoint: ENDPOINT },
  );
  assert.equal(webUnregistered.dropSubscription, false);

  const nativeTimeout = describePushDeliveryFailure(
    Object.assign(new Error("Socket timeout"), { code: "ETIMEDOUT" }),
    { userId: USER_ID, endpoint: NATIVE_TOKEN },
  );
  assert.equal(nativeTimeout.dropSubscription, false);
  assert.match(nativeTimeout.logLine, /status=timeout/);

  const nativeServer = describePushDeliveryFailure(
    { message: "UNREGISTERED", statusCode: 503, code: "UNREGISTERED" },
    { userId: USER_ID, endpoint: NATIVE_TOKEN },
  );
  assert.equal(nativeServer.dropSubscription, false);
  assert.match(nativeServer.logLine, /status=503/);
});
