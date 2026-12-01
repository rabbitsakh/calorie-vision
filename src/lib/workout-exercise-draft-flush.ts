/**
 * POST queued exercises onto their sessions, then remap set draft exercise ids.
 */

import { withBasePath } from "@/lib/paths";
import { noteOutboxHttp, noteOutboxNetwork, outboxWillSend } from "@/lib/outbox/store";
import { exerciseDraftMapped } from "@/lib/workout-flush-guards";
import {
  ensureWorkoutExerciseDraftRequestId,
  listWorkoutExerciseDrafts,
  removeWorkoutExerciseDraft,
} from "@/lib/workout-exercise-draft-queue";
import { remapWorkoutDraftIds } from "@/lib/workout-set-draft-queue";

type FlushResult = {
  flushed: number;
  lastSession: unknown | null;
};

export async function flushWorkoutExerciseDrafts(): Promise<FlushResult> {
  let flushed = 0;
  let lastSession: unknown | null = null;

  for (const draft of listWorkoutExerciseDrafts()) {
    if (!outboxWillSend(draft.id)) continue;
    const clientRequestId = ensureWorkoutExerciseDraftRequestId(draft.id);
    try {
      const resp = await fetch(
        withBasePath(`/api/workouts/${draft.sessionId}/exercises`),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: draft.name,
            kind: draft.exerciseKind,
            clientRequestId,
          }),
        },
      );
      if (!resp.ok) {
        noteOutboxHttp(draft.id, resp.status, "workout-exercise");
        break;
      }
      const data = (await resp.json()) as {
        session?: {
          exercises?: Array<{ id: string; name: string; clientRequestId?: string | null }>;
        };
      };
      lastSession = data.session ?? lastSession;
      const match =
        data.session?.exercises?.find(
          (exercise) => clientRequestId && exercise.clientRequestId === clientRequestId,
        ) ??
        data.session?.exercises?.find((exercise) => exercise.name === draft.name && exercise.id) ??
        data.session?.exercises?.at(-1);
      if (!match || !exerciseDraftMapped(draft.id, match.id)) {
        // Keep draft queued — set drafts still reference local-ex-*.
        break;
      }
      remapWorkoutDraftIds({
        exerciseIdMap: { [draft.id]: match.id },
      });
      removeWorkoutExerciseDraft(draft.id);
      flushed += 1;
    } catch {
      noteOutboxNetwork(draft.id, "network");
      break;
    }
  }

  return { flushed, lastSession };
}
