/** Бесконечная анимация стоит, если её не должно быть видно. */
export function infiniteMotionPaused(input: {
  reducedMotion: boolean;
  documentHidden: boolean;
  inView: boolean;
}): boolean {
  return input.reducedMotion || input.documentHidden || !input.inView;
}

export function animationIsInfinite(iterationCount: string): boolean {
  return iterationCount.split(",").some((part) => part.trim() === "infinite");
}
