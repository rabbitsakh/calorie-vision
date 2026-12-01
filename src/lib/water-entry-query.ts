/**
 * Обход запросов, пока колонки drink нет.
 * Файл только для сервера: его импортирует prisma.ts.
 * Клиент его не трогает, иначе Prisma попадёт в браузер.
 */

const RECORD_OPS = new Set([
  "findMany",
  "findFirst",
  "findFirstOrThrow",
  "findUnique",
  "findUniqueOrThrow",
  "create",
  "update",
  "upsert",
  "delete",
]);

const SAFE_SELECT = {
  id: true,
  userId: true,
  date: true,
  ml: true,
  clientRequestId: true,
  createdAt: true,
};

function stripDrinkData(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripDrinkData);
  if (!value || typeof value !== "object") return value;
  const data = { ...(value as Record<string, unknown>) };
  delete data.drink;
  return data;
}

export function waterEntryArgsWithoutDrink(operation: string, args: unknown): unknown {
  if (!args || typeof args !== "object") return args;
  const next = { ...(args as Record<string, unknown>) };
  if ("data" in next) next.data = stripDrinkData(next.data);
  if ("create" in next) next.create = stripDrinkData(next.create);
  if ("update" in next) next.update = stripDrinkData(next.update);
  if (!RECORD_OPS.has(operation)) return next;
  if (next.select && typeof next.select === "object" && !Array.isArray(next.select)) {
    const select = { ...(next.select as Record<string, unknown>) };
    delete select.drink;
    next.select = select;
  } else if (!next.include) {
    next.select = { ...SAFE_SELECT };
  }
  return next;
}
