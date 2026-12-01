import { saveRowOnce } from "@/lib/meal-idempotency";

/**
 * Повтор стакана с тем же ключом не увеличивает сумму: total считается по уже лежащим строкам.
 */
export async function recordWaterOnce<T extends { ml: number }>(opts: {
  clientRequestId: unknown;
  findExisting: (clientRequestId: string) => Promise<T | null>;
  create: () => Promise<T>;
  totalMl: () => Promise<number>;
}): Promise<{ entry: T; totalMl: number; created: boolean }> {
  const saved = await saveRowOnce({
    clientRequestId: opts.clientRequestId,
    findExisting: opts.findExisting,
    create: opts.create,
  });
  return { entry: saved.row, totalMl: await opts.totalMl(), created: saved.created };
}
