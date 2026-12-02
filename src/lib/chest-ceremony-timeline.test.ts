import assert from "node:assert/strict";
import test from "node:test";
import { ART_RARITIES } from "./chest-art.ts";
import { buildTimeline, timelineEnd } from "./chest-ceremony-timeline.ts";

test("полная сцена идёт по возрастанию и кончается не позже 3.3 с", () => {
  for (const rarity of ART_RARITIES) {
    const beats = buildTimeline({ rarity, reduced: false });
    let prev = -1;
    for (const beat of beats) {
      assert.ok(beat.at >= prev, `${rarity} ${beat.phase}`);
      prev = beat.at;
      assert.ok(beat.duration > 0);
    }
    assert.ok(timelineEnd(beats) <= 3300);
    assert.equal(beats[0]?.cues[0], "rise");
    assert.ok(beats.some((beat) => beat.cues.includes("open")));
    assert.ok(beats.some((beat) => beat.cues.includes("reward")));
    assert.ok(beats.some((beat) => beat.cues.includes("land")));
  }
});

test("урезанная сцена короче 600 мс и без качания, свечения и вылета", () => {
  const beats = buildTimeline({ rarity: "epic", reduced: true });
  assert.ok(timelineEnd(beats) <= 600);
  for (const beat of beats) {
    assert.equal(["shake", "glow", "fly"].includes(beat.phase), false);
  }
  assert.equal(beats.at(-1)?.phase, "card");
  assert.deepEqual(beats.at(-1)?.cues, ["reward"]);
});
