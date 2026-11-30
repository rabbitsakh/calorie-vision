import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clientRequestIdForAttempt,
  clientRequestIdsOf,
  finishClientRequestAttempt,
  newClientRequestId,
  normalizeClientRequestId,
  withClientRequestId,
  withClientRequestIdsOnBody,
} from "./meal-request-id.ts";

test("ключ записи: длина, обрезка и запрещённые символы", () => {
  assert.equal(normalizeClientRequestId(undefined), null);
  assert.equal(normalizeClientRequestId(123), null);
  assert.equal(normalizeClientRequestId("   "), null);
  assert.equal(normalizeClientRequestId("short"), null);
  assert.equal(normalizeClientRequestId("abc defg"), null);
  assert.equal(normalizeClientRequestId("ключ-записи"), null);
  assert.equal(normalizeClientRequestId("a".repeat(7)), null);
  assert.equal(normalizeClientRequestId("a".repeat(65)), null);
  assert.equal(normalizeClientRequestId("a".repeat(8)), "a".repeat(8));
  assert.equal(normalizeClientRequestId("b".repeat(64)), "b".repeat(64));
  assert.equal(normalizeClientRequestId("  req-keep_01  "), "req-keep_01");
  const uuid = newClientRequestId();
  assert.equal(normalizeClientRequestId(uuid), uuid);
  assert.equal(uuid.length, 36);
});

test("без randomUUID запасной ключ всё ещё проходит проверку", () => {
  const original = crypto.randomUUID;
  Object.defineProperty(crypto, "randomUUID", {
    value: undefined,
    configurable: true,
    writable: true,
  });
  try {
    const id = newClientRequestId();
    assert.equal(normalizeClientRequestId(id), id);
    assert.ok(id.startsWith("cv"));
    assert.notEqual(id, newClientRequestId());
  } finally {
    Object.defineProperty(crypto, "randomUUID", {
      value: original,
      configurable: true,
      writable: true,
    });
  }
});

test("повтор кнопки держит один ключ, пока попытка не закрыта", () => {
  const scope = "meal:lunch:test";
  finishClientRequestAttempt(scope);
  const first = clientRequestIdForAttempt(scope);
  const second = clientRequestIdForAttempt(scope);
  const other = clientRequestIdForAttempt("meal:dinner:test");
  assert.equal(second, first);
  assert.notEqual(other, first);
  assert.equal(normalizeClientRequestId(first), first);

  finishClientRequestAttempt(scope);
  const next = clientRequestIdForAttempt(scope);
  assert.notEqual(next, first);
  finishClientRequestAttempt(scope);
  finishClientRequestAttempt("meal:dinner:test");
  finishClientRequestAttempt("нет-такой-попытки");
});

test("уже валидный ключ не подменяется и не копирует строку", () => {
  const row = { dishName: "Борщ", calories: 171, clientRequestId: "req-keep-01" };
  assert.equal(withClientRequestId(row), row);

  const trimmed = withClientRequestId({ dishName: "Борщ", clientRequestId: "  req-keep-01 " });
  assert.equal(trimmed.clientRequestId, "req-keep-01");
  assert.equal(trimmed.dishName, "Борщ");

  const generated = withClientRequestId({ dishName: "Гречка", clientRequestId: "bad" });
  assert.equal(normalizeClientRequestId(generated.clientRequestId), generated.clientRequestId);
  assert.notEqual(generated.clientRequestId, "bad");
});

test("пакет и одиночное тело получают ключи, кривые отбрасываются", () => {
  const batch = withClientRequestIdsOnBody({
    note: "обед",
    entries: [
      { dishName: "А" },
      { dishName: "Б", clientRequestId: "req-keep-01" },
      { dishName: "В", clientRequestId: "  req-keep-02 " },
    ],
  });
  assert.ok("entries" in batch);
  assert.equal(batch.note, "обед");
  assert.equal(batch.entries[1]?.clientRequestId, "req-keep-01");
  assert.equal(batch.entries[2]?.clientRequestId, "req-keep-02");
  assert.equal(normalizeClientRequestId(batch.entries[0]?.clientRequestId), batch.entries[0]?.clientRequestId);

  const single = withClientRequestIdsOnBody({ dishName: "Суп", clientRequestId: "req-keep-03" });
  assert.ok(!("entries" in single));
  assert.equal(single.clientRequestId, "req-keep-03");

  assert.deepEqual(
    clientRequestIdsOf({
      clientRequestId: "nope",
      entries: [
        { clientRequestId: "req-keep-01" },
        { clientRequestId: "short" },
        { clientRequestId: null },
        { clientRequestId: " req-keep-02 " },
      ],
    }),
    ["req-keep-01", "req-keep-02"],
  );
  assert.deepEqual(clientRequestIdsOf({ clientRequestId: "req-keep-03" }), ["req-keep-03"]);
  assert.deepEqual(clientRequestIdsOf({}), []);
});
