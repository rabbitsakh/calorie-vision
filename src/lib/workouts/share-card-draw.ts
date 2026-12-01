import type { WorkoutShareCard } from "@/lib/workouts/share-card";

function wrapLine(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** PNG итога тренировки. На картинке только дата, время, тоннаж, подходы и рекорды. */
export async function renderWorkoutSharePng(card: WorkoutShareCard): Promise<Blob> {
  const w = 720;
  const h = 900;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#0f766e");
  grad.addColorStop(0.55, "#0d9488");
  grad.addColorStop(1, "#134e4a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "#ecfdf5";
  ctx.font = "600 28px Unbounded, Manrope, system-ui, sans-serif";
  ctx.fillText("Калоринка", 48, 72);
  ctx.font = "500 22px Manrope, system-ui, sans-serif";
  ctx.fillStyle = "rgba(236,253,245,0.8)";
  ctx.fillText(card.date, 48, 112);

  const tiles: Array<[string, string]> = [
    ["Время", card.elapsedLabel],
    ["Тоннаж", card.loadLabel],
    ["Подходы", card.setsLabel],
  ];
  let x = 48;
  for (const [label, value] of tiles) {
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    roundRect(ctx, x, 170, 200, 120, 20);
    ctx.fill();
    ctx.fillStyle = "rgba(236,253,245,0.75)";
    ctx.font = "500 18px Manrope, system-ui, sans-serif";
    ctx.fillText(label, x + 16, 210);
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 28px Manrope, system-ui, sans-serif";
    ctx.fillText(value, x + 16, 256);
    x += 212;
  }

  ctx.fillStyle = "#ffffff";
  ctx.font = "700 22px Manrope, system-ui, sans-serif";
  ctx.fillText("Рекорды", 48, 350);
  ctx.font = "500 22px Manrope, system-ui, sans-serif";
  const lines = card.records.slice(0, 4);
  if (lines.length === 0) {
    ctx.fillStyle = "rgba(236,253,245,0.75)";
    ctx.fillText("Без новых рекордов", 48, 396);
  } else {
    let y = 376;
    for (const line of lines) {
      const wrapped = wrapLine(ctx, line, 584);
      const boxH = 28 + wrapped.length * 30;
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      roundRect(ctx, 48, y, 624, boxH, 16);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      wrapped.forEach((part, index) => ctx.fillText(part, 68, y + 36 + index * 30));
      y += boxH + 12;
    }
  }

  ctx.fillStyle = "rgba(236,253,245,0.65)";
  ctx.font = "500 20px Manrope, system-ui, sans-serif";
  ctx.fillText("calorievision.ru", 48, 850);

  return await new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("blob"))), "image/png");
  });
}
