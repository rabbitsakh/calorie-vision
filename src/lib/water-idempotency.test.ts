import assert from "node:assert/strict";
import test from "node:test";
import { recordWaterOnce } from "./water-idempotency.ts";

type Glass = { id: string; ml: number; clientRequestId: string | null };

test("повтор POST с тем же ключом не увеличивает сумму воды", async () => {
  const rows: Glass[] = [];
  const save = (ml: number, clientRequestId: string) =>
    recordWaterOnce<Glass>({
      clientRequestId,
      findExisting: async (key) => rows.find((row) => row.clientRequestId === key) ?? null,
      create: async () => {
        const row = { id: `w${rows.length + 1}`, ml, clientRequestId };
        rows.push(row);
        return row;
      },
      totalMl: async () => rows.reduce((sum, row) => sum + row.ml, 0),
    });

  const first = await save(250, "water-key-01");
  const second = await save(250, "water-key-01");
  assert.equal(first.created, true);
  assert.equal(first.totalMl, 250);
  assert.equal(second.created, false);
  assert.equal(second.entry.id, first.entry.id);
  assert.equal(second.totalMl, 250);
  assert.equal(rows.length, 1);
});

test("стакан без ключа каждый раз прибавляется", async () => {
  const rows: Glass[] = [];
  const save = (ml: number) =>
    recordWaterOnce<Glass>({
      clientRequestId: null,
      findExisting: async () => null,
      create: async () => {
        const row = { id: `w${rows.length + 1}`, ml, clientRequestId: null };
        rows.push(row);
        return row;
      },
      totalMl: async () => rows.reduce((sum, row) => sum + row.ml, 0),
    });

  const first = await save(200);
  const second = await save(200);
  assert.equal(first.totalMl, 200);
  assert.equal(second.totalMl, 400);
  assert.notEqual(first.entry.id, second.entry.id);
});
