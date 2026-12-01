"use client";

import type { ReactNode } from "react";
import { Sheet } from "@/components/ds/ui";

/**
 * Нижний лист поверх WebView. Портал в documentElement: внутри .cv-app-main
 * (overflow: auto) position:fixed на Android прилипает к низу всей страницы.
 */
export function GymSheetFrame({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Sheet
      open
      plain
      hideTitle
      title={label}
      onClose={onClose}
      panelClassName="gym-sheet"
      centerOnWide
      liftForKeyboard
      initialFocus="field"
    >
      {children}
    </Sheet>
  );
}

export function SessionSheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <GymSheetFrame label={title} onClose={onClose}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-[var(--foreground)]">{title}</h3>
        <button
          type="button"
          className="min-h-[44px] px-2 text-sm font-medium text-[var(--muted-strong)]"
          onClick={onClose}
        >
          Закрыть
        </button>
      </div>
      {children}
    </GymSheetFrame>
  );
}
