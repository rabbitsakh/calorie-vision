import assert from "node:assert/strict";
import { after, before, test } from "node:test";

process.env.DATABASE_URL ||= "mysql://calorie:password@127.0.0.1:3306/calorie_vision";
process.env.FUNNEL_ANALYTICS = "off";

const USER_ID = "user-push-drop";
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/secret-endpoint";

const deleted: Array<{ userId: string; endpoint: string }> = [];
const logs: string[] = [];
const originalError = console.error;

let discardFailedPushSubscription: typeof import("./push-drop.ts").discardFailedPushSubscription;
let disconnect: () => Promise<void> = async () => {};

before(async () => {
  const { prisma } = await import("./prisma.ts");
  disconnect = () => prisma.$disconnect();
  prisma.pushSubscription.deleteMany = (async (args: {
    where?: { userId?: string; endpoint?: string };
  }) => {
    deleted.push({
      userId: String(args.where?.userId ?? ""),
      endpoint: String(args.where?.endpoint ?? ""),
    });
    return { count: 1 };
  }) as typeof prisma.pushSubscription.deleteMany;

  console.error = (...args: unknown[]) => {
    logs.push(args.map(String).join(" "));
  };

  ({ discardFailedPushSubscription } = await import("./push-drop.ts"));
});

after(async () => {
  console.error = originalError;
  await disconnect();
});

test("410 снимает подписку через Prisma и пишет одну строку лога", async () => {
  deleted.length = 0;
  logs.length = 0;
  const failure = await discardFailedPushSubscription(
    { message: "Received unexpected response code", statusCode: 410 },
    {
      userId: USER_ID,
      endpoint: ENDPOINT,
      kind: "gym",
      logPrefix: "[cron/reminders] push",
    },
  );
  assert.equal(failure.dropSubscription, true);
  assert.equal(deleted.length, 1);
  assert.deepEqual(deleted[0], { userId: USER_ID, endpoint: ENDPOINT });
  assert.equal(logs.length, 1);
  assert.match(logs[0] ?? "", /^\[cron\/reminders\] push user=[0-9a-f]{8} kind=gym status=410$/);
  assert.equal((logs[0] ?? "").includes(ENDPOINT), false);
  assert.equal((logs[0] ?? "").includes(USER_ID), false);
});

test("404 тоже снимает подписку", async () => {
  deleted.length = 0;
  logs.length = 0;
  await discardFailedPushSubscription(
    { statusCode: 404 },
    {
      userId: USER_ID,
      endpoint: ENDPOINT,
      logPrefix: "[push/test]",
    },
  );
  assert.equal(deleted.length, 1);
  assert.equal(logs.length, 1);
  assert.match(logs[0] ?? "", /status=404/);
});

test("5xx и таймаут подписку не удаляют", async () => {
  deleted.length = 0;
  logs.length = 0;
  await discardFailedPushSubscription(
    { statusCode: 503 },
    { userId: USER_ID, endpoint: ENDPOINT, kind: "gym", logPrefix: "[cron/reminders] push" },
  );
  await discardFailedPushSubscription(new Error("Socket timeout"), {
    userId: USER_ID,
    endpoint: ENDPOINT,
    kind: "gym",
    logPrefix: "[cron/reminders] push",
  });
  assert.equal(deleted.length, 0);
  assert.equal(logs.length, 2);
  assert.match(logs[0] ?? "", /status=503/);
  assert.match(logs[1] ?? "", /status=timeout/);
});

test("нативный UNREGISTERED снимает только нативную подписку", async () => {
  deleted.length = 0;
  logs.length = 0;
  const nativeEndpoint = "fcm-native-device-token";
  await discardFailedPushSubscription(
    { code: "NotRegistered", message: "NotRegistered" },
    {
      userId: USER_ID,
      endpoint: nativeEndpoint,
      logPrefix: "[cron/reminders] push",
    },
  );
  assert.equal(deleted.length, 1);
  assert.equal(deleted[0]?.endpoint, nativeEndpoint);
  assert.match(logs[0] ?? "", /status=NotRegistered/);
  assert.equal((logs[0] ?? "").includes(nativeEndpoint), false);
});
