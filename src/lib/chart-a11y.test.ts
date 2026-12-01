import assert from "node:assert/strict";
import { test } from "node:test";
import { chartAriaLabel } from "./chart-a11y.ts";

test("подпись графика коротко называет края", () => {
  assert.equal(chartAriaLabel("Калории", []), "Калории. Нет чисел.");
  assert.equal(chartAriaLabel("Вес", [{ label: "1 янв", value: "70 кг" }]), "Вес. 1 янв: 70 кг.");
  assert.match(
    chartAriaLabel("Калории", [
      { label: "1 янв", value: "1600 ккал" },
      { label: "2 янв", value: "1800 ккал" },
    ]),
    /2 точек, от 1 янв: 1600 ккал до 2 янв: 1800 ккал/,
  );
});
