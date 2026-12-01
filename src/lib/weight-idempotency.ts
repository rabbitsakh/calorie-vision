import { saveRowOnce } from "@/lib/meal-idempotency";

/** Повтор веса с тем же ключом возвращает уже созданную строку и не пишет вторую. */
export async function recordWeightOnce<T>(opts: {
  clientRequestId: unknown;
  findExisting: (clientRequestId: string) => Promise<T | null>;
  create: () => Promise<T>;
}): Promise<{ entry: T; created: boolean }> {
  const saved = await saveRowOnce(opts);
  return { entry: saved.row, created: saved.created };
}
