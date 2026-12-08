import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { OPEN_SESSION_IDLE_GRACE_SEC, sessionBillableElapsedSec } from "../day-facts.ts";
import {
  applyPause,
  applyResume,
  formatSessionClock,
  liveWorkoutElapsedLabel,
  normalizeSessionClockTimes,
  sessionClockStatus,
  sessionElapsedSec,
  shouldAutoStartWorkoutClock,
} from "./session-clock.ts";

describe("sessionElapsedSec", () => {
  it("counts running time minus pauses", () => {
    const started = new Date("2026-09-20T10:00:00.000Z");
    const now = Date.parse("2026-09-20T10:10:00.000Z");
    assert.equal(
      sessionElapsedSec(
        { startedAt: started, endedAt: null, pausedAt: null, pausedMs: 60_000 },
        now,
      ),
      9 * 60,
    );
  });

  it("freezes while paused", () => {
    const started = new Date("2026-09-20T10:00:00.000Z");
    const pausedAt = new Date("2026-09-20T10:05:00.000Z");
    const now = Date.parse("2026-09-20T10:20:00.000Z");
    assert.equal(
      sessionElapsedSec(
        { startedAt: started, endedAt: null, pausedAt, pausedMs: 0 },
        now,
      ),
      5 * 60,
    );
  });

  it("после фона продолжает от startedAt, а не от числа тиков", () => {
    const started = new Date("2026-11-12T06:00:00.000Z");
    const clock = { startedAt: started, endedAt: null, pausedAt: null, pausedMs: 0 };
    const frozenAt = started.getTime() + 20_000;
    const returnedAt = started.getTime() + 8 * 60_000;
    assert.equal(sessionElapsedSec(clock, frozenAt), 20);
    assert.equal(sessionElapsedSec(clock, returnedAt), 8 * 60);
    assert.equal(formatSessionClock(sessionElapsedSec(clock, returnedAt)), "08:00");
  });

  it("uses endedAt when finished", () => {
    assert.equal(
      sessionElapsedSec({
        startedAt: "2026-09-20T10:00:00.000Z",
        endedAt: "2026-09-20T10:30:00.000Z",
        pausedAt: null,
        pausedMs: 120_000,
      }),
      28 * 60,
    );
  });
});

describe("normalizeSessionClockTimes", () => {
  it("accepts valid start/end", () => {
    const r = normalizeSessionClockTimes({
      startedAt: "2026-09-20T10:00:00.000Z",
      endedAt: "2026-09-20T11:00:00.000Z",
    });
    assert.equal(r.ok, true);
    if (r.ok) {
      assert.equal(r.data.pausedAt, null);
      assert.equal(r.data.startedAt?.toISOString(), "2026-09-20T10:00:00.000Z");
      assert.equal(r.data.endedAt?.toISOString(), "2026-09-20T11:00:00.000Z");
    }
  });

  it("rejects end before start", () => {
    const r = normalizeSessionClockTimes({
      startedAt: "2026-09-20T11:00:00.000Z",
      endedAt: "2026-09-20T10:00:00.000Z",
    });
    assert.equal(r.ok, false);
  });
});

describe("pause/resume + format", () => {
  it("accumulates pause on resume", () => {
    const pausedAt = new Date("2026-09-20T10:05:00.000Z");
    const now = new Date("2026-09-20T10:07:00.000Z");
    const r = applyResume({ startedAt: null, endedAt: null, pausedAt, pausedMs: 1000 }, now);
    assert.equal(r.pausedAt, null);
    assert.equal(r.pausedMs, 1000 + 120_000);
    assert.equal(formatSessionClock(65), "01:05");
    assert.equal(sessionClockStatus({ startedAt: new Date(), endedAt: null, pausedAt: null, pausedMs: 0 }), "running");
    assert.equal(
      sessionClockStatus({
        startedAt: new Date(),
        endedAt: null,
        pausedAt: new Date(),
        pausedMs: 0,
      }),
      "paused",
    );
    const p = applyPause({ startedAt: new Date(), endedAt: null, pausedAt: null, pausedMs: 0 }, now);
    assert.ok(p.pausedAt);
  });
});

describe("живые часы на экране", () => {
  const started = Date.parse("2026-11-30T18:00:00.000Z");
  const running = {
    startedAt: new Date(started),
    endedAt: null,
    pausedAt: null,
    pausedMs: 0,
  };

  it("после 30:00 идёт дальше, расход при старом подходе — нет", () => {
    const session = {
      ...running,
      exercises: [{ sets: [{ completed: true, createdAt: new Date(started) }] }],
    };
    let now = started;
    for (let sec = 0; sec < 30 * 60; sec += 1) now += 1000;
    assert.equal(liveWorkoutElapsedLabel(running, now), "30:00");
    now += 1000;
    assert.equal(liveWorkoutElapsedLabel(running, now), "30:01");
    now = started + 45 * 60 * 1000;
    assert.equal(liveWorkoutElapsedLabel(running, now), "45:00");
    assert.equal(sessionBillableElapsedSec(session, now), OPEN_SESSION_IDLE_GRACE_SEC);
    assert.equal(formatSessionClock(sessionBillableElapsedSec(session, now)), "30:00");
  });

  it("пауза вычитается и после получаса", () => {
    const now = started + 50 * 60 * 1000;
    assert.equal(
      liveWorkoutElapsedLabel({ ...running, pausedMs: 5 * 60 * 1000 }, now),
      "45:00",
    );
    assert.equal(
      liveWorkoutElapsedLabel(
        { ...running, pausedAt: new Date(started + 12 * 60 * 1000) },
        now,
      ),
      "12:00",
    );
  });

  it("фейковые таймеры: прыжок как после блокировки экрана", (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: started });
    try {
      assert.equal(liveWorkoutElapsedLabel(running), "00:00");
      t.mock.timers.tick(20_000);
      assert.equal(liveWorkoutElapsedLabel(running), "00:20");
      // Интервал в фоне не тикал — на экране сразу фактическое время.
      t.mock.timers.tick(45 * 60 * 1000);
      assert.equal(liveWorkoutElapsedLabel(running), "45:20");
    } finally {
      t.mock.timers.reset();
    }
  });

  it("часы стартуют с открытия тренировки, а не с первого подхода", () => {
    assert.equal(shouldAutoStartWorkoutClock("idle"), true);
    assert.equal(shouldAutoStartWorkoutClock(null), true);
    assert.equal(shouldAutoStartWorkoutClock("running"), false);
    assert.equal(shouldAutoStartWorkoutClock("paused"), false);
    assert.equal(shouldAutoStartWorkoutClock("finished"), false);
  });

  it("экран тренировки берёт часы от старта, не из расхода", () => {
    const view = readFileSync(new URL("../../components/WorkoutsView.tsx", import.meta.url), "utf8");
    assert.match(view, /liveWorkoutElapsedLabel\(/);
    assert.equal(view.includes("sessionBillableElapsedSec"), false);
  });
});
