/**
 * Push local offline sessions to the server, then remap set/finish draft ids.
 */

import { withBasePath } from "@/lib/paths";
import { noteOutboxHttp, noteOutboxNetwork, outboxWillSend } from "@/lib/outbox/store";
import { localSessionExercisesFullyMapped } from "@/lib/workout-flush-guards";
import {
  ensureLocalWorkoutRequestIds,
  listLocalWorkoutSessions,
  removeLocalWorkoutSession,
  type LocalWorkoutExercise,
} from "@/lib/workout-local-session";
import { remapWorkoutExerciseDraftSessionIds } from "@/lib/workout-exercise-draft-queue";
import { remapWorkoutDraftIds } from "@/lib/workout-set-draft-queue";

type FlushResult = {
  flushed: number;
  lastSessionId: string | null;
  lastSession: unknown | null;
};

/**
 * Create each local session + its exercises on the server.
 * Stops on first network failure so remaining stay queued.
 */
export async function flushLocalWorkoutSessions(): Promise<FlushResult> {
  let flushed = 0;
  let lastSessionId: string | null = null;
  let lastSession: unknown | null = null;

  for (const queued of listLocalWorkoutSessions()) {
    if (!outboxWillSend(queued.id)) continue;
    const local = ensureLocalWorkoutRequestIds(queued);
    try {
      const createResp = await fetch(withBasePath("/api/workouts"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: local.date,
          muscleGroups: local.muscleKeys,
          progressRate: local.progressRate,
          note: local.note,
          clientRequestId: local.clientRequestId,
        }),
      });
      if (!createResp.ok) {
        noteOutboxHttp(local.id, createResp.status, "workout-session");
        break;
      }
      const created = (await createResp.json()) as {
        session?: { id?: string };
      };
      const serverSessionId = created.session?.id;
      if (!serverSessionId) break;

      const exerciseIdMap: Record<string, string> = {};
      let sessionPayload: unknown = created.session;

      let exercisesOk = true;
      for (const ex of local.exercises) {
        const exResp = await fetch(
          withBasePath(`/api/workouts/${serverSessionId}/exercises`),
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: ex.name,
              kind: ex.kind,
              clientRequestId: ex.clientRequestId,
            }),
          },
        );
        if (!exResp.ok) {
          noteOutboxHttp(local.id, exResp.status, "workout-exercise");
          exercisesOk = false;
          break;
        }
        const exData = (await exResp.json()) as {
          session?: {
            exercises?: Array<{ id: string; name: string; clientRequestId?: string | null }>;
          };
        };
        sessionPayload = exData.session ?? sessionPayload;
        const known = new Set(Object.values(exerciseIdMap));
        const match = matchFlushedExercise(exData.session?.exercises, ex, known);
        if (match) {
          exerciseIdMap[ex.id] = match.id;
        } else {
          exercisesOk = false;
          break;
        }
      }

      const localExIds = local.exercises.map((e) => e.id);
      const fullyMapped =
        exercisesOk && localSessionExercisesFullyMapped(localExIds, exerciseIdMap);

      // Always remap what we know so set drafts can advance; never drop local
      // session until every exercise id is mapped (avoids orphan local-ex-*).
      if (Object.keys(exerciseIdMap).length > 0 || fullyMapped) {
        remapWorkoutDraftIds({
          sessionIdMap: { [local.id]: serverSessionId },
          exerciseIdMap,
        });
        remapWorkoutExerciseDraftSessionIds({ [local.id]: serverSessionId });
      }

      if (!fullyMapped) {
        // Keep local session queued for retry; stop the loop so user sees leftovers.
        break;
      }

      removeLocalWorkoutSession(local.id);
      flushed += 1;
      lastSessionId = serverSessionId;
      lastSession = sessionPayload;

      // If local was finished offline, keep finish draft (now remapped).
      // Clock start is already applied via POST startedAt.
    } catch {
      noteOutboxNetwork(local.id, "network");
      break;
    }
  }

  return { flushed, lastSessionId, lastSession };
}

function matchFlushedExercise(
  exercises: Array<{ id: string; name: string; clientRequestId?: string | null }> | undefined,
  local: LocalWorkoutExercise,
  known: Set<string>,
): { id: string } | undefined {
  if (local.clientRequestId) {
    const byKey = exercises?.find(
      (exercise) => exercise.clientRequestId === local.clientRequestId && !known.has(exercise.id),
    );
    if (byKey) return byKey;
  }
  return (
    exercises?.find((exercise) => exercise.name === local.name && !known.has(exercise.id)) ??
    exercises?.filter((exercise) => !known.has(exercise.id)).at(-1)
  );
}
