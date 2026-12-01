import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  buildOutfitShareUrl,
  outfitCardCaption,
  outfitCardLines,
  outfitShareFileName,
  outfitShareText,
  paletteFromStyle,
  OUTFIT_SHARE_BRAND,
  OUTFIT_SHARE_ORIGIN,
} from "./share-outfit.ts";

describe("открытка наряда", () => {
  test("код в ?ref= кодируется, без кода остаётся чистый origin", () => {
    assert.equal(buildOutfitShareUrl("a b"), `${OUTFIT_SHARE_ORIGIN}/?ref=a%20b`);
    assert.equal(buildOutfitShareUrl("q/w+"), `${OUTFIT_SHARE_ORIGIN}/?ref=q%2Fw%2B`);
    assert.equal(buildOutfitShareUrl("абв"), `${OUTFIT_SHARE_ORIGIN}/?ref=${encodeURIComponent("абв")}`);
    assert.equal(buildOutfitShareUrl(null), OUTFIT_SHARE_ORIGIN);
    assert.equal(buildOutfitShareUrl(undefined), OUTFIT_SHARE_ORIGIN);
    assert.equal(buildOutfitShareUrl(""), OUTFIT_SHARE_ORIGIN);
    assert.equal(buildOutfitShareUrl("   "), OUTFIT_SHARE_ORIGIN);
    assert.equal(buildOutfitShareUrl("ok", "https://example.test/"), "https://example.test/?ref=ok");
    assert.equal(buildOutfitShareUrl(null, "https://example.test/"), "https://example.test");
  });

  test("текст шаринга и строки картинки без цифр дневника", () => {
    const url = buildOutfitShareUrl("Ab12cd");
    const lines = outfitCardLines("Повар", url);
    assert.equal(lines.title, "Повар");
    assert.equal(lines.caption, "Мой маскот теперь Повар");
    assert.equal(outfitCardCaption("Повар"), lines.caption);
    assert.equal(lines.brand, OUTFIT_SHARE_BRAND);
    assert.equal(lines.url, url);
    assert.equal(outfitShareText("Повар", url), `Мой маскот в Калоринке теперь Повар ${url}`);
    const painted = `${lines.title} ${lines.caption} ${lines.brand}`;
    assert.doesNotMatch(painted, /\d|ккал|серия|кг/i);
    assert.doesNotMatch(outfitShareText("Повар", buildOutfitShareUrl(null)), /\?ref=/);
    assert.equal(outfitShareFileName("pajama"), "kalorinka-pajama.png");
  });

  test("палитра берётся из токенов, пустой токен не подменяется", () => {
    const style = {
      getPropertyValue(name: string) {
        const values: Record<string, string> = {
          "--background": " var(--background) ",
          "--card": "white",
          "--foreground": "black",
          "--muted-strong": "gray",
          "--accent": "teal",
        };
        return values[name] ?? "";
      },
    };
    assert.equal(paletteFromStyle(style)?.background, "var(--background)");
    assert.equal(paletteFromStyle({ getPropertyValue: () => "" }), null);
    assert.equal(
      paletteFromStyle({
        getPropertyValue(name: string) {
          return name === "--accent" ? "" : "x";
        },
      }),
      null,
    );
  });
});
