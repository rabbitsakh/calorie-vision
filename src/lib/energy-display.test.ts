import assert from "node:assert/strict";
import test from "node:test";
import { formatKcalCount } from "./day-card.ts";
import { energyAria, energyBand, formatEnergyKcal } from "./energy-display.ts";

test("обёртка калорий совпадает с formatKcalCount", () => {
  assert.equal(formatEnergyKcal(1240), formatKcalCount(1240));
  assert.equal(formatEnergyKcal(0), "0");
});

test("словарь: граница 90%, перебор и отсутствие цели", () => {
  const target = 2000;
  assert.equal(energyBand({ eaten: target * 0.9 - 1, target }).word, "мало");
  assert.equal(energyBand({ eaten: target * 0.9, target }).word, "норма");
  assert.equal(energyBand({ eaten: target, target }).word, "норма");
  assert.equal(energyBand({ eaten: target + 1, target }).word, "много");
  assert.equal(energyBand({ eaten: 0, target }).tone, "low");

  const empty = energyBand({ eaten: 0, target: null });
  assert.equal(empty.word, "пока пусто");
  assert.notEqual(empty.word, "норма");
  const logged = energyBand({ eaten: 480, target: 0 });
  assert.equal(logged.word, "записи есть");
  assert.notEqual(logged.word, "норма");
  assert.equal(energyAria(480, logged.word), "записи есть, 480 ккал");
});

test("коридор ужесточает «мало» и отпускает верх", () => {
  const target = 2000;
  const inside = energyBand({ eaten: 2100, target, corridorRatio: 0.1 });
  assert.equal(inside.word, "норма");
  const underCorridor = energyBand({ eaten: target * 0.91, target, corridorRatio: 0.08 });
  assert.equal(underCorridor.word, "мало");
  const overCorridor = energyBand({ eaten: target * 1.2, target, corridorRatio: 0.1 });
  assert.equal(overCorridor.word, "много");
});
