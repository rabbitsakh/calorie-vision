import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { renderPdfDocument } from "./pdf-document.ts";

test("renderPdfDocument returns a PDF with Cyrillic sections", async () => {
  const lines = Array.from({ length: 80 }, (_, index) => `Подход ${index + 1}: жим лёжа 80 кг × 8`);
  const buffer = await renderPdfDocument({
    subtitle: "Дневник тренировок",
    periodLabel: "1–18 августа 2026",
    timezone: "Europe/Moscow",
    sections: [
      {
        title: "Дневник тренировок",
        empty: "Нет тренировок за выбранный период.",
        blocks: [
          {
            heading: "18 августа · Жим",
            sub: "Грудь",
            lines,
          },
        ],
      },
      {
        title: "Вес",
        empty: "Нет записей веса.",
        blocks: [],
      },
    ],
  });

  assert.ok(buffer.length > 500);
  assert.equal(buffer.subarray(0, 5).toString("utf8"), "%PDF-");
  assert.match(buffer.toString("latin1"), /DejaVuSans/);
});

test("renderPdfDocument still renders an empty document", async () => {
  const buffer = await renderPdfDocument({
    subtitle: "Дневник тренировок",
    periodLabel: "весь период",
    timezone: "UTC",
    sections: [
      {
        title: "Дневник тренировок",
        empty: "Нет тренировок за выбранный период.",
        blocks: [],
      },
    ],
  });
  assert.equal(buffer.subarray(0, 5).toString("utf8"), "%PDF-");
});

test("next config keeps pdfkit external and hides x-powered-by", () => {
  const src = readFileSync(join(process.cwd(), "next.config.ts"), "utf8");
  assert.match(src, /poweredByHeader:\s*false/);
  assert.match(src, /serverExternalPackages:\s*\[[^\]]*["']pdfkit["']/s);
});
