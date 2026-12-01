import assert from "node:assert/strict";
import test from "node:test";
import {
  calorieRing,
  calorieRingDash,
  greetingFor,
  intakeCountLabel,
  nutrientFillRatio,
  waterFillRatio,
} from "./home-screen.ts";

test("greetingFor: утро, день, вечер и ночь в заданном поясе", () => {
  const tz = "Europe/Moscow";
  assert.equal(greetingFor(new Date("2026-12-01T02:00:00Z"), tz), "Доброе утро");
  assert.equal(greetingFor(new Date("2026-12-01T09:30:00Z"), tz), "Добрый день");
  assert.equal(greetingFor(new Date("2026-12-01T15:00:00Z"), tz), "Добрый вечер");
  assert.equal(greetingFor(new Date("2026-12-01T21:30:00Z"), tz), "Доброй ночи");
  assert.equal(greetingFor(new Date("2026-12-01T00:30:00Z"), tz), "Доброй ночи");
});

test("calorieRing: остаток, перебор замыкает дугу, пустая цель", () => {
  const left = calorieRing(1240, 2100);
  assert.equal(left.over, false);
  assert.equal(left.caption, "осталось");
  assert.equal(left.value, "860");
  assert.ok(Math.abs(left.ratio - 1240 / 2100) < 1e-9);
  assert.equal(left.ariaLabel, "Съедено 1\u00a0240 из 2\u00a0100 ккал, осталось 860");

  const over = calorieRing(2300, 2100);
  assert.equal(over.over, true);
  assert.equal(over.ratio, 1);
  assert.equal(over.caption, "сверх");
  assert.equal(over.value, "200");
  assert.match(over.ariaLabel, /сверх цели 200/);

  const empty = calorieRing(0, null);
  assert.equal(empty.ratio, 0);
  assert.equal(empty.ariaLabel, "Съедено 0 ккал");

  const exact = calorieRing(2100, 2100);
  assert.equal(exact.over, false);
  assert.equal(exact.ratio, 1);
  assert.equal(exact.value, "0");
});

test("calorieRingDash: доля переводится в stroke-dashoffset", () => {
  const empty = calorieRingDash(0, 10);
  assert.equal(empty.offset, empty.circumference);
  const full = calorieRingDash(1, 10);
  assert.equal(full.offset, 0);
  const half = calorieRingDash(0.5, 10);
  assert.ok(Math.abs(half.offset - half.circumference / 2) < 1e-9);
  const clamped = calorieRingDash(2, 10);
  assert.equal(clamped.offset, 0);
});

test("nutrientFillRatio и waterFillRatio держатся в 0…1", () => {
  assert.equal(nutrientFillRatio(62, 120), 62 / 120);
  assert.equal(nutrientFillRatio(140, 100), 1);
  assert.equal(nutrientFillRatio(10, null), 0);
  assert.equal(waterFillRatio(700, 2500), 700 / 2500);
  assert.equal(waterFillRatio(3000, 2500), 1);
  assert.equal(waterFillRatio(0, 2500), 0);
  assert.equal(waterFillRatio(100, 0), 0);
});

test("intakeCountLabel: русские формы", () => {
  assert.equal(intakeCountLabel(0), "0 приёмов");
  assert.equal(intakeCountLabel(1), "1 приём");
  assert.equal(intakeCountLabel(2), "2 приёма");
  assert.equal(intakeCountLabel(5), "5 приёмов");
  assert.equal(intakeCountLabel(11), "11 приёмов");
  assert.equal(intakeCountLabel(21), "21 приём");
});
