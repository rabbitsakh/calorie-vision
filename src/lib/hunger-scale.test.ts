import assert from "node:assert/strict";
import test from "node:test";
import {
  hungerCaption,
  newestHungerPromptId,
  readHunger,
} from "./hunger-scale.ts";

test("голод: 1–5, пусто и мусор", () => {
  assert.deepEqual(readHunger(undefined, "до еды"), { ok: true, value: null });
  assert.deepEqual(readHunger(null, "до еды"), { ok: true, value: null });
  assert.deepEqual(readHunger("", "после еды"), { ok: true, value: null });
  assert.deepEqual(readHunger(1, "до еды"), { ok: true, value: 1 });
  assert.deepEqual(readHunger(5, "после еды"), { ok: true, value: 5 });
  assert.equal(readHunger(0, "до еды").ok, false);
  assert.equal(readHunger(6, "до еды").ok, false);
  assert.equal(readHunger(1.5, "до еды").ok, false);
  assert.equal(readHunger("4", "до еды").ok, false);
  assert.equal(readHunger("много", "после еды").ok, false);
  const bad = readHunger(9, "до еды");
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.match(bad.error, /от 1 до 5/);
});

test("подпись голода только если значение есть", () => {
  assert.equal(hungerCaption(null, null), null);
  assert.equal(hungerCaption(4), "до еды: 4");
  assert.equal(hungerCaption(4, 2), "до еды: 4 · после: 2");
  assert.equal(hungerCaption(undefined, 3), "после: 3");
});

test("плашка голода — одна свежая запись и гаснет", () => {
  const now = Date.parse("2026-12-02T13:00:10.000Z");
  const id = newestHungerPromptId(
    [
      { id: "old", createdAt: "2026-12-02T12:00:00.000Z", hungerBefore: null },
      { id: "fresh", createdAt: "2026-12-02T13:00:04.000Z", hungerBefore: null },
      { id: "answered", createdAt: "2026-12-02T13:00:08.000Z", hungerBefore: 3 },
    ],
    now,
  );
  assert.equal(id, "fresh");
  assert.equal(
    newestHungerPromptId(
      [{ id: "fresh", createdAt: "2026-12-02T13:00:04.000Z", hungerBefore: null }],
      now + 20_000,
    ),
    null,
  );
});
