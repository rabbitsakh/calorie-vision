/** Короткая подпись графика для скринридера: итог, не каждый столбец. */

export function chartAriaLabel(
  title: string,
  points: readonly { label: string; value: string }[],
): string {
  if (points.length === 0) return `${title}. Нет чисел.`;
  const first = points[0]!;
  const last = points[points.length - 1]!;
  if (points.length === 1) return `${title}. ${first.label}: ${first.value}.`;
  return `${title}. ${points.length} точек, от ${first.label}: ${first.value} до ${last.label}: ${last.value}.`;
}
