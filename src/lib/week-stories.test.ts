import assert from "node:assert/strict";
import test from "node:test";
import {
  buildWeekStories,
  canOpenWeekStories,
  isWeekStoryWindow,
  shouldAutoOpenWeekStory,
  visibleWeekSlides,
  weekStorySeenKey,
  type WeekStorySlide,
} from "./week-stories.ts";

const base = {
  weekStart: "2026-06-01",
  weekEnd: "2026-06-07",
  closest: { date: "2026-06-03", calories: 1840, diff: 40 },
  calorieTarget: 2000,
  streak: 6,
  avgWaterMl: 1500,
  outfits: [{ title: "Дождевик", earnedAt: "2026-06-04" }],
  rainbowCount: 3 as number | null,
  hideNumbers: false,
};

test("пять слайдов, без цифр слово вместо ккал, радуга и чужой наряд пропускаются", () => {
  const slides = buildWeekStories(base);
  assert.deepEqual(
    slides.map((slide) => slide.id),
    ["best", "streak", "water", "outfit", "rainbow"],
  );
  assert.match(slides[0]?.body ?? "", /1\s?840/);
  const quiet = buildWeekStories({ ...base, hideNumbers: true });
  assert.equal(quiet[0]?.body, "норма");
  assert.match(quiet[0]?.exact ?? "", /1\s?840/);
  assert.doesNotMatch(quiet[0]?.body ?? "", /ккал/);

  const thin = buildWeekStories({
    ...base,
    outfits: [{ title: "Старый", earnedAt: "2026-05-01" }],
    rainbowCount: null,
  });
  assert.deepEqual(
    thin.map((slide) => slide.id),
    ["best", "streak", "water"],
  );
});

test("пустые слайды не открывают просмотр", () => {
  const blank = {
    id: "best",
    kicker: "   ",
    title: "",
    body: "",
    detail: null,
    exact: null,
    tone: "neutral",
  } as WeekStorySlide;
  assert.equal(canOpenWeekStories(null), false);
  assert.equal(canOpenWeekStories([]), false);
  assert.equal(canOpenWeekStories([blank]), false);
  assert.equal(visibleWeekSlides([blank, buildWeekStories(base)[1]!]).length, 1);
  assert.equal(canOpenWeekStories(buildWeekStories(base)), true);
});

test("автопоказ только в конце недели и один раз на эту неделю", () => {
  assert.equal(isWeekStoryWindow("2026-06-06"), true);
  assert.equal(isWeekStoryWindow("2026-06-07"), true);
  assert.equal(isWeekStoryWindow("2026-06-08"), true);
  assert.equal(isWeekStoryWindow("2026-06-09"), false);
  const today = "2026-06-06";
  assert.equal(weekStorySeenKey(today), "2026-06-01");
  assert.equal(
    shouldAutoOpenWeekStory({ today, endDate: today, daysLogged: 2, seenWeek: null }),
    true,
  );
  assert.equal(
    shouldAutoOpenWeekStory({ today, endDate: today, daysLogged: 2, seenWeek: "2026-06-01" }),
    false,
  );
  assert.equal(
    shouldAutoOpenWeekStory({ today, endDate: today, daysLogged: 1, seenWeek: null }),
    false,
  );
  assert.equal(
    shouldAutoOpenWeekStory({ today: "2026-06-09", endDate: "2026-06-09", daysLogged: 4, seenWeek: null }),
    false,
  );
});
