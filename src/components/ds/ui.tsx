"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { announce, subscribeAnnounce } from "@/lib/live-announce";
import {
  listFocusable,
  nextFocusIndex,
  sheetShouldCloseFromSwipe,
  sheetShouldDismiss,
} from "@/lib/sheet-a11y";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger";
};

/** Primary, secondary, or destructive action. Danger is only for irreversible steps. */
export function Button({
  variant = "primary",
  className = "",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`ds-btn ds-btn--${variant} ${className}`.trim()}
      {...props}
    />
  );
}

export function Card({ className = "", ...props }: HTMLAttributes<HTMLElement>) {
  return <section className={`ds-card ${className}`.trim()} {...props} />;
}

type ChipProps = ButtonHTMLAttributes<HTMLButtonElement> & { on?: boolean };

export function Chip({ on = false, className = "", type = "button", ...props }: ChipProps) {
  return (
    <button
      type={type}
      className={`ds-chip${on ? " is-on" : ""} ${className}`.trim()}
      aria-pressed={on}
      {...props}
    />
  );
}

export function Field({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`ds-field ${className}`.trim()} {...props} />;
}

type RowProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  title: string;
  hint?: string;
};

export function ListRow({ title, hint, className = "", type = "button", ...props }: RowProps) {
  return (
    <button type={type} className={`ds-row ${className}`.trim()} {...props}>
      <span className="min-w-0 text-left">
        <span className="block font-semibold">{title}</span>
        {hint ? <span className="mt-0.5 block text-xs text-[var(--muted)]">{hint}</span> : null}
      </span>
      <span aria-hidden className="shrink-0 text-[var(--muted)]">
        →
      </span>
    </button>
  );
}

export function EmptyState({
  title,
  hint,
  action,
  className = "",
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`ds-empty ${className}`.trim()}>
      <p className="scene-empty__title">{title}</p>
      {hint ? <p className="scene-empty__hint">{hint}</p> : null}
      {action}
    </div>
  );
}

export function useAnnounce(): (message: string) => void {
  return announce;
}

/** Общий живой регион: сохранения, ошибки и отмена. */
export function LiveAnnouncer() {
  const [message, setMessage] = useState("");

  useEffect(() => {
    return subscribeAnnounce((next) => {
      setMessage("");
      window.requestAnimationFrame(() => setMessage(next));
    });
  }, []);

  return (
    <div className="ds-live" role="status" aria-live="polite" aria-atomic="true">
      {message}
    </div>
  );
}

type SheetProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  hint?: string;
  children: ReactNode;
  restoreFocusRef?: RefObject<HTMLElement | null>;
  /** Элемент внутри children, если заголовок рисует сам лист. */
  labelledBy?: string;
  hideTitle?: boolean;
  plain?: boolean;
  panelClassName?: string;
  rootClassName?: string;
  bodyClassName?: string;
  testId?: string;
  dismissable?: boolean;
  aboveTabs?: boolean;
  centerOnWide?: boolean;
  liftForKeyboard?: boolean;
  initialFocus?: "close" | "field";
  zIndex?: number;
};

/**
 * Нижний лист: портал, затемнение, одна ручка, Escape, фокус и safe-area.
 */
export function Sheet({
  open,
  onClose,
  title,
  hint,
  children,
  restoreFocusRef,
  labelledBy,
  hideTitle = false,
  plain = false,
  panelClassName = "",
  rootClassName = "",
  bodyClassName = "",
  testId,
  dismissable = true,
  aboveTabs = false,
  centerOnWide = false,
  liftForKeyboard = false,
  initialFocus = "close",
  zIndex = 80,
}: SheetProps) {
  const reactId = useId();
  const titleId = labelledBy ?? `sheet-title-${reactId.replace(/:/g, "")}`;
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const restoreRef = useRef(restoreFocusRef);
  const [mounted, setMounted] = useState(false);
  onCloseRef.current = onClose;
  restoreRef.current = restoreFocusRef;

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open || !mounted) return;
    const previously = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    const field = panel?.querySelector<HTMLElement>("input, textarea, select");
    const close = panel?.querySelector<HTMLElement>("[data-sheet-close]");
    const focusTarget = initialFocus === "field" ? field ?? close : close;
    focusTarget?.focus({ preventScroll: true });

    const onKey = (event: KeyboardEvent) => {
      if (sheetShouldDismiss(event.key, dismissable)) {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !panel) return;
      const items = listFocusable(panel);
      if (items.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const current = items.indexOf(document.activeElement as HTMLElement);
      const next = nextFocusIndex(current, items.length, event.shiftKey);
      event.preventDefault();
      items[next]?.focus();
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      const restore = restoreRef.current?.current ?? previously;
      if (restore && document.contains(restore)) restore.focus();
    };
  }, [open, mounted, dismissable, initialFocus]);

  useEffect(() => {
    if (!open || !liftForKeyboard) return;
    const panel = panelRef.current;
    const vv = window.visualViewport;
    if (!vv || !panel) return;
    const sync = () => {
      const keyboard = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      panel.style.marginBottom = keyboard > 0 ? `${keyboard}px` : "";
    };
    sync();
    vv.addEventListener("resize", sync);
    vv.addEventListener("scroll", sync);
    return () => {
      vv.removeEventListener("resize", sync);
      vv.removeEventListener("scroll", sync);
      if (panel) panel.style.marginBottom = "";
    };
  }, [open, liftForKeyboard]);

  if (!open || !mounted) return null;

  const finishDrag = (clientY: number, startY: number) => {
    const panel = panelRef.current;
    if (!panel) return;
    const dy = clientY - startY;
    panel.style.transform = "";
    if (dismissable && sheetShouldCloseFromSwipe(dy)) onCloseRef.current();
  };

  return createPortal(
    <div
      className={`ds-sheet-root${aboveTabs ? " ds-sheet-root--above-tabs" : ""}${centerOnWide ? " ds-sheet-root--center" : ""} ${rootClassName}`.trim()}
      style={{ zIndex }}
      onClick={() => {
        if (dismissable) onCloseRef.current();
      }}
    >
      <div
        ref={panelRef}
        className={`ds-sheet-panel${plain ? " ds-sheet-panel--plain" : ""} ${panelClassName}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-testid={testId}
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="ds-sheet-handle"
          aria-label="Закрыть лист"
          data-sheet-close={hideTitle || labelledBy ? "" : undefined}
          onPointerDown={(event) => {
            const startY = event.clientY;
            const handle = event.currentTarget;
            handle.setPointerCapture(event.pointerId);
            const move = (next: PointerEvent) => {
              if (!panelRef.current) return;
              const dy = Math.max(0, next.clientY - startY);
              panelRef.current.style.transform = `translateY(${dy}px)`;
            };
            const up = (next: PointerEvent) => {
              handle.removeEventListener("pointermove", move);
              handle.removeEventListener("pointerup", up);
              handle.removeEventListener("pointercancel", up);
              finishDrag(next.clientY, startY);
            };
            handle.addEventListener("pointermove", move);
            handle.addEventListener("pointerup", up);
            handle.addEventListener("pointercancel", up);
          }}
        >
          <span className="ds-sheet-grip" />
        </button>
        {labelledBy ? null : hideTitle ? (
          <h2 id={titleId} className="ds-sr">
            {title}
          </h2>
        ) : (
          <div className="ds-sheet-head">
            <div className="min-w-0">
              <h2 id={titleId}>{title}</h2>
              {hint ? <p className="ds-sheet-hint">{hint}</p> : null}
            </div>
            <button type="button" className="btn-quiet" data-sheet-close onClick={() => onCloseRef.current()}>
              Закрыть
            </button>
          </div>
        )}
        <div className={`ds-sheet-body ${bodyClassName}`.trim()}>{children}</div>
      </div>
    </div>,
    document.documentElement,
  );
}

/** Presentational bottom sheet. The caller owns open state and the backdrop. */
export function BottomSheet({
  title,
  children,
  className = "",
}: {
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`gym-sheet ds-sheet ${className}`.trim()} role="dialog" aria-label={title}>
      {title ? <p className="ds-eyebrow">{title}</p> : null}
      {children}
    </div>
  );
}
