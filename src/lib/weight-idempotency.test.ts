import assert from "node:assert/strict";
import test from "node:test";
import { recordWeightOnce } from "./weight-idempotency.ts";

type Weight = { id: string; weightKg: number; clientRequestId: string | null };

test("повтор POST с тем же ключом не создаёт второй вес", async () => {
  const rows: Weight[] = [];
  const save = (weightKg: number, clientRequestId: string) =>
    recordWeightOnce<Weight>({
      clientRequestId,
      findExisting: async (key) => rows.find((row) => row.clientRequestId === key) ?? null,
      create: async () => {
        const row = { id: `kg${rows.length + 1}`, weightKg, clientRequestId };
        rows.push(row);
        return row;
      },
    });

  const first = await save(72.4, "weight-key-01");
  const second = await save(80, "weight-key-01");
  assert.equal(first.created, true);
  assert.equal(second.created, false);
  assert.equal(second.entry.id, first.entry.id);
  assert.equal(second.entry.weightKg, 72.4);
  assert.equal(rows.length, 1);
});
