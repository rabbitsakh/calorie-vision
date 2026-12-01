import assert from "node:assert/strict";
import test from "node:test";
import { compositeOver, contrastRatio } from "./contrast.ts";

test("белый на чёрном даёт 21:1", () => {
  const ratio = contrastRatio("#ffffff", "#000000");
  assert.ok(Math.abs(ratio - 21) < 0.01, String(ratio));
  assert.equal(contrastRatio("#000", "#fff"), ratio);
});

test("белый на бирюзе кнопки около 5.2:1", () => {
  const ratio = contrastRatio("#ffffff", "#0b7a72");
  assert.ok(Math.abs(ratio - 5.2) < 0.05, String(ratio));
});

test("подложка героя темнее самой светлой точки", () => {
  const mixed = compositeOver("#2e8f5e", "rgba(0, 0, 0, 0.18)");
  const plain = contrastRatio("#ffffff", "#2e8f5e");
  const scrim = contrastRatio("#ffffff", mixed);
  assert.ok(scrim > plain);
  assert.ok(scrim >= 4.5, `${mixed} ${scrim}`);
});
