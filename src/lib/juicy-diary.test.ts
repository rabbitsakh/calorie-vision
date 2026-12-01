import assert from "node:assert/strict";
import test from "node:test";
import {
  calorieShareRatio,
  caloriesByDate,
  dayKcalRemainder,
  dayRingDash,
  dayRingStroke,
  dayRingTone,
  diarySourceChip,
  macroBarSegments,
  trailingDayKeys,
} from "./juicy-diary.ts";

test("полоса недели — семь дней до выбранной даты", () => {
  assert.deepEqual(trailingDayKeys("2026-12-01"), [
    "2026-11-25",
    "2026-11-26",
    "2026-11-27",
    "2026-11-28",
    "2026-11-29",
    "2026-11-30",
    "2026-12-01",
  ]);
});

test("доля калорий и цвет кольца", () => {
  assert.equal(calorieShareRatio(0, 2100), 0);
  assert.equal(calorieShareRatio(1240, 0), 0);
  assert.equal(calorieShareRatio(1240, null), 0);
  assert.equal(calorieShareRatio(2100, 2100), 1);
  assert.ok(Math.abs(calorieShareRatio(2163, 2100) - 1.03) < 1e-9);
  assert.equal(dayRingTone(0), "empty");
  assert.equal(dayRingTone(1), "met");
  assert.equal(dayRingTone(1.03), "met");
  assert.equal(dayRingTone(1.03001), "over");
  assert.equal(dayRingStroke("met"), "var(--accent)");
  assert.equal(dayRingStroke("over"), "var(--accent-streak)");
  assert.equal(dayRingStroke("empty"), "transparent");
  assert.equal(dayRingDash(0, 100), 0);
  assert.equal(dayRingDash(0.5, 100), 50);
  assert.equal(dayRingDash(1.4, 100), 100);
});

test("остаток дня и полоса БЖУ", () => {
  assert.deepEqual(dayKcalRemainder(1240, 2100), { kind: "left", kcal: 860 });
  assert.deepEqual(dayKcalRemainder(2300.4, 2100.2), { kind: "over", kcal: 200 });
  const segments = macroBarSegments(62, 38, 140);
  assert.deepEqual(
    segments.map((segment) => segment.letter + segment.grams),
    ["Б62", "Ж38", "У140"],
  );
  const share = segments.reduce((sum, segment) => sum + segment.share, 0);
  assert.ok(Math.abs(share - 1) < 1e-9);
  assert.deepEqual(macroBarSegments(0, 0, 0).map((segment) => segment.share), [0, 0, 0]);
});

test("метка источника только из известного поля", () => {
  assert.equal(diarySourceChip(null), null);
  assert.equal(diarySourceChip("  "), null);
  assert.equal(diarySourceChip("gigachat"), "по фото");
  assert.equal(diarySourceChip("gigachat-plate"), "по фото");
  assert.equal(diarySourceChip("openfoodfacts-barcode"), "штрихкод");
  assert.equal(diarySourceChip("barcode-user"), "штрихкод");
  assert.equal(diarySourceChip("gigachat-lookup"), "текстом");
  assert.equal(diarySourceChip("custom-food"), "текстом");
  assert.equal(diarySourceChip("correction-memory"), null);
});

test("калории недель склеиваются по дате", () => {
  const map = caloriesByDate([
    [
      { date: "2026-11-30", calories: 1800 },
      { date: "2026-12-01", calories: 900 },
    ],
    [{ date: "2026-11-24", calories: 1500 }],
    null,
  ]);
  assert.equal(map.get("2026-11-24"), 1500);
  assert.equal(map.get("2026-12-01"), 900);
  assert.equal(map.has("2026-11-25"), false);
});
