export const SHEET_SWIPE_CLOSE_PX = 72;

const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "textarea:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

export function sheetShouldDismiss(key: string, dismissable = true): boolean {
  return dismissable && (key === "Escape" || key === "Esc");
}

/** Закрытие только свайпом вниз дальше порога. */
export function sheetShouldCloseFromSwipe(deltaY: number): boolean {
  return deltaY > SHEET_SWIPE_CLOSE_PX;
}

export function nextFocusIndex(current: number, count: number, shift: boolean): number {
  if (count <= 0) return -1;
  if (current < 0) return shift ? count - 1 : 0;
  const index = current >= count ? count - 1 : current;
  if (shift) return index <= 0 ? count - 1 : index - 1;
  return index >= count - 1 ? 0 : index + 1;
}

export function listFocusable(root: ParentNode): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => {
    if (el.closest("[aria-hidden='true']")) return false;
    const style = getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden";
  });
}
