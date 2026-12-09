/**
 * Запись User.uiPrefsJson под блокировкой строки.
 * Тема и пауза серии читают весь JSON и пишут его целиком.
 * Без FOR UPDATE параллельная выдача вещи затирает wardrobe.earned или день рождения.
 */

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseStoredJson } from "@/lib/wardrobe-store";

export type UiPrefsPatch =
  | { next: unknown }
  | { error: string; status: number };

export async function updateUserUiPrefs(
  userId: string,
  mutate: (current: unknown) => UiPrefsPatch,
): Promise<UiPrefsPatch> {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRawUnsafe<Array<{ uiPrefsJson: unknown }>>(
      "SELECT uiPrefsJson FROM `User` WHERE id = ? FOR UPDATE",
      userId,
    );
    if (rows.length === 0) {
      return { error: "Пользователь не найден", status: 404 };
    }
    const stored = parseStoredJson(rows[0]?.uiPrefsJson ?? null);
    const patch = mutate(stored);
    if ("error" in patch) return patch;
    await tx.user.update({
      where: { id: userId },
      data: { uiPrefsJson: (patch.next ?? {}) as Prisma.InputJsonValue },
    });
    return patch;
  });
}
