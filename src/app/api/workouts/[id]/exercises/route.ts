import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";
import {
  defaultExerciseKind,
  parseExerciseKind,
} from "@/lib/workouts/exercise-kind";
import { resolveLoggedExercise } from "@/lib/workouts/catalog-link";
import { touchExerciseLibrary } from "@/lib/workouts/library";
import { isMuscleGroupKey } from "@/lib/workouts/muscle-groups";
import { serializeSessionDetail, sessionInclude } from "@/lib/workouts/serialize";
import { normalizeClientRequestId } from "@/lib/meal-request-id";
import { saveWorkoutRowOnce } from "@/lib/workouts/idempotency";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, context: Ctx) {
  try {
    const { session, response } = await requireSession();
    if (response) return response;

    const { id: sessionId } = await context.params;
    const owned = await prisma.workoutSession.findFirst({
      where: { id: sessionId, userId: session.user.id },
      include: { muscles: true },
    });
    if (!owned) {
      return NextResponse.json({ error: "Тренировка не найдена" }, { status: 404 });
    }

    const body = (await request.json()) as {
      name?: string;
      muscleGroup?: string | null;
      kind?: unknown;
      clientRequestId?: unknown;
    };
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
    if (!name) {
      return NextResponse.json({ error: "Укажите название упражнения" }, { status: 400 });
    }

    let muscleGroup: string | null = null;
    if (body.muscleGroup != null && String(body.muscleGroup).trim()) {
      const key = String(body.muscleGroup).trim();
      if (!isMuscleGroupKey(key)) {
        return NextResponse.json({ error: "Некорректная группа мышц" }, { status: 400 });
      }
      muscleGroup = key;
    }

    const fallbackKind = defaultExerciseKind(owned.muscles.map((m) => m.groupKey));
    const requestedKind =
      body.kind !== undefined
        ? parseExerciseKind(body.kind, fallbackKind)
        : muscleGroup === "cardio"
          ? "cardio"
          : fallbackKind;
    const resolved = resolveLoggedExercise({
      name,
      kind: requestedKind,
      muscleGroup,
    });

    const clientRequestId = normalizeClientRequestId(body.clientRequestId);
    const maxOrder = await prisma.workoutExercise.aggregate({
      where: { sessionId },
      _max: { sortOrder: true },
    });

    const saved = await saveWorkoutRowOnce({
      clientRequestId,
      findExisting: async (key) => {
        const hit = await prisma.workoutExercise.findFirst({
          where: { sessionId, clientRequestId: key },
          select: { id: true },
        });
        return hit ? { id: hit.id } : null;
      },
      create: () =>
        prisma.$transaction(async (tx) => {
          const created = await tx.workoutExercise.create({
            data: {
              sessionId,
              name: resolved.name,
              kind: resolved.kind,
              muscleGroup: resolved.muscleGroup,
              catalogId: resolved.catalogId,
              sortOrder: (maxOrder._max.sortOrder ?? -1) + 1,
              ...(clientRequestId ? { clientRequestId } : {}),
            },
          });
          await touchExerciseLibrary(tx, session.user.id, {
            name: resolved.name,
            kind: resolved.kind,
            muscleGroup: resolved.muscleGroup,
            catalogId: resolved.catalogId,
          });
          return { id: created.id };
        }),
    });

    const row = await prisma.workoutSession.findFirstOrThrow({
      where: { id: sessionId },
      include: sessionInclude,
    });

    return NextResponse.json(
      { session: serializeSessionDetail(row), catalogRestSec: resolved.defaultRestSec },
      { status: saved.created ? 201 : 200 },
    );
  } catch (error) {
    console.error("POST /api/workouts/[id]/exercises", error);
    return NextResponse.json({ error: "Не удалось добавить упражнение" }, { status: 500 });
  }
}
