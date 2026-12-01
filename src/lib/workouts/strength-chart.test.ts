import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildStrengthChart, type StrengthChartSession } from "./strength-chart.ts";

function session(
  date: string,
  sets: StrengthChartSession["sets"],
  kind = "strength",
): StrengthChartSession {
  return { date, kind, sets };
}

const working = (weightKg: number, reps: number, completed = true) => ({
  weightKg,
  reps,
  completed,
  setType: "working",
});

describe("buildStrengthChart", () => {
  it("оставляет пропуски недель пустыми и отмечает новый рекорд", () => {
    const chart = buildStrengthChart({
      today: "2026-03-18",
      weeks: 8,
      sessions: [
        session("2026-02-02", [working(80, 5)]),
        session("2026-02-16", [working(90, 5)]),
      ],
    });
    assert.equal(chart.show, true);
    assert.equal(chart.weeks.length, 8);
    const filled = chart.weeks.filter((week) => week.e1rm != null);
    assert.equal(filled.length, 2);
    const gap = chart.weeks.findIndex((week) => week.weekStart === "2026-02-09");
    assert.equal(chart.weeks[gap]?.e1rm, null);
    assert.equal(filled[0]?.pr, true);
    assert.equal(filled[1]?.pr, true);
    assert.ok((filled[1]?.e1rm ?? 0) > (filled[0]?.e1rm ?? 0));
  });

  it("не рисует кардио и подходы, которые не отмечены сделанными", () => {
    const cardio = buildStrengthChart({
      today: "2026-03-18",
      sessions: [session("2026-03-16", [{ weightKg: null, reps: null, completed: true, setType: "working" }], "cardio")],
    });
    assert.equal(cardio.show, false);

    const planned = buildStrengthChart({
      today: "2026-03-18",
      sessions: [session("2026-03-16", [working(100, 5, false)])],
    });
    assert.equal(planned.show, false);

    const mixed = buildStrengthChart({
      today: "2026-03-18",
      sessions: [session("2026-03-16", [working(100, 5, false), working(60, 8, true)])],
    });
    assert.equal(mixed.show, true);
    const point = mixed.weeks.find((week) => week.e1rm != null);
    assert.equal(point?.e1rm, 76);
  });
});
