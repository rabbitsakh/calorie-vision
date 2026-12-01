import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

test("«Сегодня» без вложенных details и с тремя зонами", () => {
  const page = readFileSync(join(root, "app/ration/page.tsx"), "utf8");
  assert.equal(page.includes("<details"), false);
  assert.match(page, /aria-label="Сейчас"/);
  assert.match(page, /aria-label="Дневник"/);
  assert.match(page, /DayProgressCard/);
  assert.match(page, /part="action"/);
});

test("отмена в дневнике и счётчик покупок не опрашивают чаще секунды", () => {
  const diary = readFileSync(join(root, "components/DailyLog.tsx"), "utf8");
  const chip = readFileSync(join(root, "components/ShoppingCountChip.tsx"), "utf8");
  assert.doesNotMatch(diary, /setInterval\(/);
  assert.doesNotMatch(chip, /setInterval\(/);
  assert.match(diary, /nextUndoDeadline/);
  assert.match(chip, /SHOPPING_LIST_CHANGED_EVENT/);
});
