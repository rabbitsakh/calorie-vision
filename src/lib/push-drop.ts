import { prisma } from "@/lib/prisma";
import {
  describePushDeliveryFailure,
  type PushDeliveryFailure,
} from "@/lib/push-delivery-error";

type PushDropStore = {
  pushSubscription: {
    deleteMany: (args: {
      where: { userId: string; endpoint: string };
    }) => Promise<unknown>;
  };
};

/**
 * Пишет одну строку лога и при 404/410 (или нативном «токен недействителен»)
 * снимает подписку. 5xx и таймаут запись в БД не трогают.
 */
export async function discardFailedPushSubscription(
  error: unknown,
  context: {
    userId: string;
    endpoint: string;
    kind?: string;
    logPrefix: string;
  },
  store: PushDropStore = prisma,
): Promise<PushDeliveryFailure> {
  const failure = describePushDeliveryFailure(error, {
    userId: context.userId,
    kind: context.kind,
    endpoint: context.endpoint,
  });
  console.error(`${context.logPrefix} ${failure.logLine}`);
  if (failure.dropSubscription) {
    await store.pushSubscription.deleteMany({
      where: { userId: context.userId, endpoint: context.endpoint },
    });
  }
  return failure;
}
