import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  buildWidgetWaterBody,
  cookieHeaderHasSession,
  decideWidgetWater,
  decideWidgetWaterFlush,
  planWidgetWaterAbsorb,
  widgetOutfitId,
  widgetStatusLine,
  widgetWaterLine,
  widgetWaterOutboxOp,
  WIDGET_OPEN_HINT,
} from "./home-widget.ts";

test("без цифр на виджете нет ккал, пустой снимок зовёт открыть приложение", () => {
  const quiet = widgetStatusLine({ known: true, hideNumbers: true, eaten: 1450, target: 2100 });
  assert.equal(quiet, "мало");
  assert.doesNotMatch(quiet, /\d/);
  assert.equal(widgetStatusLine({ known: true, hideNumbers: true, eaten: 2000, target: 2100 }), "норма");
  assert.equal(widgetStatusLine({ known: true, hideNumbers: true, eaten: 2600, target: 2100 }), "много");
  assert.equal(widgetStatusLine({ known: true, hideNumbers: false, eaten: 1450, target: 2100 }), "осталось 650 ккал");
  assert.match(widgetStatusLine({ known: true, hideNumbers: false, eaten: 2300, target: 2100 }), /^сверх /);
  assert.equal(widgetStatusLine({ known: false, hideNumbers: false, eaten: 10, target: 2100 }), WIDGET_OPEN_HINT);
  assert.equal(widgetWaterLine(0, 0), "");
  assert.match(widgetWaterLine(250, 2000), /л$/);
});

test("наряд виджета: ручной важнее ситуации, авто без ситуации — сезон", () => {
  assert.equal(widgetOutfitId({ equipped: "sport", situation: "pajama", seasonal: "winter" }), "sport");
  assert.equal(widgetOutfitId({ equipped: "auto", situation: "chef", seasonal: "winter" }), "chef");
  assert.equal(widgetOutfitId({ equipped: "auto", situation: null, seasonal: "autumn" }), "autumn");
  assert.equal(widgetOutfitId({ equipped: "default", situation: "chef", seasonal: "winter" }), "default");
});

test("сессия читается только из куки входа", () => {
  assert.equal(cookieHeaderHasSession(null), false);
  assert.equal(cookieHeaderHasSession("other=1"), false);
  assert.equal(cookieHeaderHasSession("next-auth.session-token="), false);
  assert.equal(cookieHeaderHasSession("__Secure-next-auth.session-token=abc"), true);
  assert.equal(cookieHeaderHasSession("a=1; authjs.session-token=zzz"), true);
});

test("стакан виджета: нет сессии и 401 открывают приложение, сеть — очередь, повтор ключа не второй стакан", () => {
  const id = "req-widget-01";
  assert.equal(decideWidgetWater({ hasSession: false, httpStatus: null, clientRequestId: id, alreadyQueued: false }).type, "open-app");
  assert.equal(
    decideWidgetWater({ hasSession: true, httpStatus: 401, clientRequestId: id, alreadyQueued: false }).type,
    "open-app",
  );
  assert.equal(
    decideWidgetWater({ hasSession: true, httpStatus: 200, clientRequestId: id, alreadyQueued: false }).type,
    "posted",
  );
  assert.equal(
    decideWidgetWater({ hasSession: true, httpStatus: null, clientRequestId: id, alreadyQueued: false }).type,
    "outbox",
  );
  assert.equal(
    decideWidgetWater({ hasSession: true, httpStatus: null, clientRequestId: id, alreadyQueued: true }).type,
    "duplicate",
  );
  assert.equal(decideWidgetWaterFlush({ hasSession: true, httpStatus: 200 }), "remove");
  assert.equal(decideWidgetWaterFlush({ hasSession: true, httpStatus: null }), "keep");
  assert.equal(decideWidgetWaterFlush({ hasSession: false, httpStatus: 200 }), "open-app");

  const body = buildWidgetWaterBody({ date: "2026-12-02", clientRequestId: id });
  assert.deepEqual(body, { date: "2026-12-02", ml: 250, clientRequestId: id });
  const op = widgetWaterOutboxOp({
    draftId: "draft-1",
    clientRequestId: id,
    date: "2026-12-02",
    createdAt: "2026-12-02T10:00:00.000Z",
  });
  assert.equal(op.queue, "water");
  assert.equal(op.item.kind, "failed-water");
  assert.equal(op.item.ml, 250);
  assert.equal(op.clientRequestId, id);

  const again = planWidgetWaterAbsorb([{ clientRequestId: id }], [op, op]);
  assert.equal(again.drafts.length, 0);
  assert.deepEqual(again.acceptedIds, [id, id]);

  const fresh = planWidgetWaterAbsorb([], [op, { item: { kind: "failed-water" } }]);
  assert.equal(fresh.drafts.length, 1);
  assert.equal(fresh.drafts[0]?.clientRequestId, id);
  assert.deepEqual(fresh.acceptedIds, [id]);
});

test("оверлей ярлыков и виджета подхватывается патчем cap sync", () => {
  const shortcuts = readFileSync("rustore/android-overlay/res/xml/shortcuts.xml", "utf8");
  assert.match(shortcuts, /ration\/\?add=photo/);
  assert.match(shortcuts, /add=water&amp;ml=250|add=water&ml=250/);
  assert.match(shortcuts, /workouts\/\?start=1/);
  const layout = readFileSync("rustore/android-overlay/res/layout/cv_widget.xml", "utf8");
  assert.match(layout, /cv_widget_add/);
  assert.match(layout, /\+250 мл|cv_widget_water/);
  const info = readFileSync("rustore/android-overlay/res/xml/cv_widget_info.xml", "utf8");
  assert.match(info, /targetCellWidth="2"/);
  assert.match(info, /resizeMode/);
  const patch = readFileSync("scripts/lib/rustore-sdk.sh", "utf8");
  assert.match(patch, /rustore_patch_capacitor_shortcuts_widget/);
  const shortcutsPatch = readFileSync("scripts/lib/rustore-shortcuts-widget.sh", "utf8");
  assert.match(
    shortcutsPatch,
    /<uses-permission android:name="android\.permission\.VIBRATE" \/>/,
  );
  const water = readFileSync("rustore/android-overlay/java/ru/calorievision/app/CvWidgetWater.java", "utf8");
  assert.match(water, /\/api\/water/);
  assert.match(water, /failed-water/);
  assert.doesNotMatch(water, /SharedPreferences[\s\S]{0,80}session-token/);
  assert.match(water, /CookieManager/);
});
