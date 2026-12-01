import assert from "node:assert/strict";
import test from "node:test";
import { saveWorkoutRowOnce } from "./idempotency.ts";

type Session = { id: string; date: string; clientRequestId: string | null };

test("два POST с одним ключом → одна сессия", async () => {
  const rows: Session[] = [];
  let creates = 0;
  const save = (clientRequestId: string, date: string) =>
    saveWorkoutRowOnce<Session>({
      clientRequestId,
      findExisting: async (key) => rows.find((row) => row.clientRequestId === key) ?? null,
      create: async () => {
        creates += 1;
        const row = { id: `s${creates}`, date, clientRequestId };
        rows.push(row);
        return row;
      },
    });

  const first = await save("workout-key-01", "2026-12-01");
  const second = await save("workout-key-01", "2026-12-02");
  assert.equal(first.created, true);
  assert.equal(second.created, false);
  assert.equal(second.row.id, first.row.id);
  assert.equal(second.row.date, "2026-12-01");
  assert.equal(rows.length, 1);
  assert.equal(creates, 1);
});

test("запрос тренировки без ключа создаёт новую сессию", async () => {
  const rows: Session[] = [];
  const save = (date: string) =>
    saveWorkoutRowOnce<Session>({
      clientRequestId: undefined,
      findExisting: async () => {
        throw new Error("без ключа поиск не нужен");
      },
      create: async () => {
        const row = { id: `s${rows.length + 1}`, date, clientRequestId: null };
        rows.push(row);
        return row;
      },
    });

  const first = await save("2026-12-01");
  const second = await save("2026-12-01");
  assert.equal(first.created, true);
  assert.equal(second.created, true);
  assert.notEqual(first.row.id, second.row.id);
});

test("гонка уникального индекса тренировки отдаёт первую сессию", async () => {
  const rows: Session[] = [{ id: "already", date: "2026-12-01", clientRequestId: "workout-race-1" }];
  let looked = 0;
  const result = await saveWorkoutRowOnce<Session>({
    clientRequestId: "workout-race-1",
    findExisting: async (key) => {
      looked += 1;
      if (looked === 1) return null;
      return rows.find((row) => row.clientRequestId === key) ?? null;
    },
    create: async () => {
      const error = new Error("unique") as Error & { code?: string };
      error.code = "P2002";
      throw error;
    },
  });
  assert.equal(result.created, false);
  assert.equal(result.row.id, "already");
});
