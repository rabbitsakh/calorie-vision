import assert from "node:assert/strict";
import test from "node:test";
import {
  addedWaterMessage,
  announce,
  cancelledMessage,
  saveErrorMessage,
  savedFoodMessage,
  subscribeAnnounce,
} from "./live-announce.ts";

test("озвучка сохранения попадает в живой регион", () => {
  const heard: string[] = [];
  const stop = subscribeAnnounce((message) => heard.push(message));
  announce(savedFoodMessage("Овсянка"));
  announce(addedWaterMessage(250));
  announce(saveErrorMessage("Нет сети"));
  announce(cancelledMessage());
  announce("   ");
  stop();
  announce(savedFoodMessage("Хлеб"));
  assert.deepEqual(heard, ["Сохранено: Овсянка", "Добавлено 250 мл", "Нет сети", "Отменено"]);
  assert.equal(savedFoodMessage("  "), "Сохранено");
  assert.equal(saveErrorMessage("  "), "Не удалось сохранить");
});
