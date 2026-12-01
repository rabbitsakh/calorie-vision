import assert from "node:assert/strict";
import { test } from "node:test";
import { exerciseUsesBarbell, formatPlateSide, layoutPlates } from "./plates.ts";

test("чётный вес раскладывается на одну сторону", () => {
  const sixty = layoutPlates(60);
  assert.equal(sixty.achievable, true);
  assert.deepEqual(sixty.perSide, [20]);
  assert.equal(formatPlateSide(sixty), "На сторону: 20");

  const hundred = layoutPlates(100);
  assert.deepEqual(hundred.perSide, [25, 15]);
  assert.equal(formatPlateSide(hundred), "На сторону: 25 + 15");

  const fine = layoutPlates(62.5);
  assert.equal(fine.achievable, true);
  assert.deepEqual(fine.perSide, [20, 1.25]);
  assert.equal(formatPlateSide(fine), "На сторону: 20 + 1,25");

  const empty = layoutPlates(20);
  assert.equal(empty.achievable, true);
  assert.deepEqual(empty.perSide, []);
  assert.equal(formatPlateSide(empty), "На сторону: без блинов");
});

test("недостижимый вес показывает ближайший меньший", () => {
  const odd = layoutPlates(61);
  assert.equal(odd.achievable, false);
  assert.equal(odd.loadedKg, 60);
  assert.deepEqual(odd.perSide, [20]);
  assert.match(formatPlateSide(odd), /Ближайший меньший: 60 кг/);

  const tiny = layoutPlates(22.3);
  assert.equal(tiny.achievable, false);
  assert.equal(tiny.loadedKg, 20);
  assert.match(formatPlateSide(tiny), /Ближайший меньший: 20 кг/);

  const under = layoutPlates(15);
  assert.equal(under.achievable, false);
  assert.match(formatPlateSide(under), /Меньше грифа 20 кг не собрать/);
});

test("штанга определяется по справочнику, иначе кнопка", () => {
  assert.equal(exerciseUsesBarbell({ catalogId: "bench-press" }), true);
  assert.equal(exerciseUsesBarbell({ catalogId: "db-bench" }), false);
  assert.equal(exerciseUsesBarbell({ name: "Жим штанги лёжа" }), true);
  assert.equal(exerciseUsesBarbell({ name: "Жим гантелей лёжа" }), false);
  assert.equal(exerciseUsesBarbell({ name: "Моё упражнение" }), false);
  assert.equal(exerciseUsesBarbell({ catalogId: "bench-press", name: "Жим гантелей лёжа" }), true);
});
