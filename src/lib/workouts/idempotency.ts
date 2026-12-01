import { saveRowOnce } from "@/lib/meal-idempotency";

/**
 * Два POST тренировки, упражнения или подхода с одним ключом дают одну строку.
 * Без ключа каждый вызов создаёт новую запись.
 */
export async function saveWorkoutRowOnce<T>(opts: {
  clientRequestId: unknown;
  findExisting: (clientRequestId: string) => Promise<T | null>;
  create: () => Promise<T>;
}): Promise<{ row: T; created: boolean }> {
  return saveRowOnce(opts);
}
