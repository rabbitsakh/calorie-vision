import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { parseOwnedIds } from "./wardrobe-client.ts";

describe("кэш полученных нарядов", () => {
  test("оставляет только известные id и не дублирует", () => {
    assert.deepEqual(parseOwnedIds(null), []);
    assert.deepEqual(parseOwnedIds(""), []);
    assert.deepEqual(parseOwnedIds("{"), []);
    assert.deepEqual(parseOwnedIds(JSON.stringify(["pajama", "nope", "pajama", 1, "sport"])), [
      "pajama",
      "sport",
    ]);
  });
});
