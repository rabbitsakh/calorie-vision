import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { resolveDisplayedScene, unlockedScenes } from "./mascot-scenes.ts";

const quiet = {
  hour: 15,
  pathname: "/ration",
  diaryEmpty: false,
  workoutActive: false,
  month: 5,
};

describe("сцены маскота", () => {
  test("без нарядов фон закрыт", () => {
    assert.deepEqual(unlockedScenes([]), []);
    assert.equal(resolveDisplayedScene({ ...quiet, choice: "auto", unlocked: [] }), null);
    assert.equal(
      resolveDisplayedScene({ ...quiet, choice: "auto", unlocked: [], hour: 23, month: 0 }),
      null,
    );
  });

  test("группа открывает свою сцену и не открывает чужую", () => {
    assert.deepEqual(unlockedScenes(["chef"]), ["kitchen"]);
    assert.deepEqual(unlockedScenes(["sport"]), ["gym"]);
    assert.deepEqual(unlockedScenes(["biker"]), ["gym"]);
    assert.deepEqual(unlockedScenes(["fisher"]), ["shore"]);
    assert.deepEqual(unlockedScenes(["sailor"]), ["shore"]);
    assert.deepEqual(unlockedScenes(["pajama"]), ["snow"]);
    assert.deepEqual(unlockedScenes(["dedmoroz", "skier"]), ["snow"]);
    assert.equal(unlockedScenes(["hero"]).includes("kitchen"), false);
  });

  test("авто: ночь, зал, пустой обед, зима, иначе берег", () => {
    const unlocked = ["kitchen", "gym", "shore", "snow"] as const;
    assert.equal(
      resolveDisplayedScene({ ...quiet, choice: "auto", unlocked, hour: 23, pathname: "/workouts" }),
      "snow",
    );
    assert.equal(
      resolveDisplayedScene({ ...quiet, choice: "auto", unlocked, pathname: "/workouts", hour: 10 }),
      "gym",
    );
    assert.equal(
      resolveDisplayedScene({ ...quiet, choice: "auto", unlocked, diaryEmpty: true, hour: 12 }),
      "kitchen",
    );
    assert.equal(
      resolveDisplayedScene({ ...quiet, choice: "auto", unlocked: ["snow"], month: 0 }),
      "snow",
    );
    assert.equal(resolveDisplayedScene({ ...quiet, choice: "auto", unlocked: ["shore"] }), "shore");
    assert.equal(resolveDisplayedScene({ ...quiet, choice: "off", unlocked }), null);
    assert.equal(resolveDisplayedScene({ ...quiet, choice: "shore", unlocked: ["shore"] }), "shore");
    assert.equal(resolveDisplayedScene({ ...quiet, choice: "shore", unlocked: [] }), null);
  });
});
