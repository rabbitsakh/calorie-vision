import assert from "node:assert/strict";
import test from "node:test";
import {
  expectedWaterMl,
  shouldSendWaterReminder,
  shouldSendWaterReminderAt,
} from "./water-pace.ts";

test("в начале дня график ещё пустой, в конце — вся цель", () => {
  assert.equal(expectedWaterMl(7, 2000), 0);
  assert.equal(expectedWaterMl(8, 2000), 0);
  assert.equal(Math.round(expectedWaterMl(14, 2000)), Math.round((6 / 13) * 2000));
  assert.equal(expectedWaterMl(21, 2000), 2000);
  assert.equal(expectedWaterMl(23, 2000), 2000);
  assert.equal(shouldSendWaterReminder({ localHour: 8, waterMl: 0, targetMl: 2000 }), false);
});

test("цель уже закрыта — не напоминаем", () => {
  assert.equal(shouldSendWaterReminder({ localHour: 18, waterMl: 2000, targetMl: 2000 }), false);
  assert.equal(shouldSendWaterReminder({ localHour: 18, waterMl: 2400, targetMl: 2000 }), false);
  assert.equal(shouldSendWaterReminder({ localHour: 18, waterMl: 0, targetMl: 0 }), false);
});

test("отставание больше 20% цели", () => {
  const target = 2000;
  const expected = expectedWaterMl(14, target);
  const justInside = expected - target * 0.2;
  assert.equal(
    shouldSendWaterReminder({ localHour: 14, waterMl: justInside, targetMl: target }),
    false,
  );
  assert.equal(
    shouldSendWaterReminder({ localHour: 14, waterMl: justInside - target * 0.01, targetMl: target }),
    true,
  );
  assert.equal(shouldSendWaterReminder({ localHour: 21, waterMl: 1500, targetMl: 2000 }), true);
  assert.equal(shouldSendWaterReminder({ localHour: 21, waterMl: 1700, targetMl: 2000 }), false);
});

test("один и тот же момент в разных поясах", () => {
  const now = new Date("2026-12-01T05:00:00.000Z");
  assert.equal(shouldSendWaterReminderAt(now, "Europe/Moscow", 0, 2000), false);
  assert.equal(shouldSendWaterReminderAt(now, "Asia/Vladivostok", 0, 2000), true);
});
