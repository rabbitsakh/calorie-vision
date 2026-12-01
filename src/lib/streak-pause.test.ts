import assert from "node:assert/strict";
import test from "node:test";
import {
  expandPauseDates,
  finishStreakPause,
  formatDayMonth,
  inclusivePauseDays,
  pauseMonthBlocked,
  pauseStatusCopy,
  pauseView,
  planStreakPause,
  readStreakPauses,
} from "./streak-pause.ts";

const NOW = "2026-06-02T12:00:00.000Z";

function plan(
  existing: ReturnType<typeof readStreakPauses>,
  start: string,
  end: string,
  today: string,
  reason: "vacation" | "sick" = "vacation",
) {
  return planStreakPause({ existing, start, end, reason, today, createdAt: NOW });
}

test("пауза до 12 декабря и подпись серии", () => {
  assert.equal(formatDayMonth("2026-12-12"), "12 декабря");
  assert.equal(pauseStatusCopy("2026-12-12", 14), "Пауза до 12 декабря · серия на паузе: 14");
});

test("длина 1–7, високосный день и смена месяца", () => {
  assert.equal(inclusivePauseDays("2026-06-02", "2026-06-02"), 1);
  assert.equal(inclusivePauseDays("2026-06-02", "2026-06-08"), 7);
  assert.equal(inclusivePauseDays("2026-06-02", "2026-06-09"), 8);
  assert.equal(inclusivePauseDays("2024-02-27", "2024-03-04"), 7);
  assert.equal(inclusivePauseDays("2024-02-27", "2024-03-05"), 8);
  assert.equal(inclusivePauseDays("2026-01-30", "2026-02-05"), 7);
  assert.equal(inclusivePauseDays("2026-02-31", "2026-03-02"), null);

  const week = plan([], "2026-06-02", "2026-06-08", "2026-06-02");
  assert.equal(week.ok, true);
  const leap = plan([], "2024-02-27", "2024-03-04", "2024-02-27");
  assert.equal(leap.ok, true);
  const tooLong = plan([], "2024-02-27", "2024-03-05", "2024-02-27");
  assert.equal(tooLong.ok, false);
});

test("нельзя начать задним числом, второй раз в месяце и поверх другой паузы", () => {
  const back = plan([], "2026-06-01", "2026-06-03", "2026-06-02");
  assert.equal(back.ok, false);
  if (!back.ok) assert.match(back.error, /задним/);

  const today = plan([], "2026-06-02", "2026-06-04", "2026-06-02");
  assert.equal(today.ok, true);
  if (!today.ok) return;

  const sameMonth = plan([today.pause], "2026-06-20", "2026-06-22", "2026-06-20");
  assert.equal(sameMonth.ok, false);
  if (!sameMonth.ok) assert.match(sameMonth.error, /месяц/);
  assert.equal(pauseMonthBlocked([today.pause], "2026-06-20"), true);

  const january = plan([], "2026-01-30", "2026-02-05", "2026-01-30");
  assert.equal(january.ok, true);
  if (!january.ok) return;
  const february = plan([january.pause], "2026-02-06", "2026-02-08", "2026-02-06");
  assert.equal(february.ok, true);

  const overlap = plan([january.pause], "2026-02-04", "2026-02-06", "2026-02-04");
  assert.equal(overlap.ok, false);
  if (!overlap.ok) assert.match(overlap.error, /пересека/);
});

test("завершение оставляет прошедшие дни, будущую паузу можно отменить", () => {
  const started = {
    start: "2026-06-01",
    end: "2026-06-07",
    reason: "sick" as const,
    createdAt: NOW,
  };
  const ended = finishStreakPause([started], "2026-06-03");
  assert.equal(ended.ok, true);
  if (!ended.ok) return;
  assert.equal(ended.pauses[0]?.start, "2026-06-01");
  assert.equal(ended.pauses[0]?.end, "2026-06-03");
  assert.deepEqual(expandPauseDates(ended.pauses), ["2026-06-01", "2026-06-02", "2026-06-03"]);

  const future = {
    start: "2026-06-10",
    end: "2026-06-12",
    reason: "vacation" as const,
    createdAt: NOW,
  };
  const cancelled = finishStreakPause([future], "2026-06-03");
  assert.equal(cancelled.ok, true);
  if (!cancelled.ok) return;
  assert.deepEqual(cancelled.pauses, []);

  const view = pauseView([started], "2026-06-03", 14);
  assert.equal(view?.active, true);
  assert.match(view?.label ?? "", /серия на паузе: 14/);
});

test("чтение пауз не берёт мусор и не требует чужих ключей", () => {
  const pauses = readStreakPauses({
    theme: "dark",
    streakPauses: [
      { start: "2026-06-02", end: "2026-06-04", reason: "vacation", createdAt: NOW },
      { start: "2026-06-02", end: "2026-06-01", reason: "vacation", createdAt: NOW },
      { start: "nope", end: "2026-06-04", reason: "vacation" },
    ],
  });
  assert.equal(pauses.length, 1);
  assert.equal(pauses[0]?.reason, "vacation");
});
