"use client";

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import {
  fieldNeedsScroll,
  inputModeForColumn,
  isProgressionUp,
  normalizeTypedField,
  parseTableNumber,
  pickEditorRowKey,
  previousAlreadyInFields,
  previousBannerText,
  stepNumericField,
  withPreviousValues,
  type SetTableRowModel,
} from "@/lib/workouts/active-set-table";
import { fieldsForKind, type ExerciseKind } from "@/lib/workouts/exercise-kind";
import { formatPlateSide, layoutPlates } from "@/lib/workouts/plates";
import { planHintLabel } from "@/lib/workouts/repeat-plan";
import { SET_TYPE_LABELS, type SetType } from "@/lib/workouts/set-meta";

export type SetTableFields = {
  kg: string;
  reps: string;
  km: string;
  time: string;
};

type FieldKey = keyof SetTableFields;

type Props = {
  kind: ExerciseKind;
  /** Штанга по справочнику: подсказка блинов сразу. Иначе — кнопка «Блины». */
  barbell?: boolean;
  rows: SetTableRowModel[];
  busy?: boolean;
  addLabel: string;
  onFieldChange: (row: SetTableRowModel, fields: SetTableFields) => void;
  onCommit: (row: SetTableRowModel, fields: SetTableFields) => void;
  onLog: (row: SetTableRowModel, fields: SetTableFields) => void;
  onCycleType: (row: SetTableRowModel) => void;
  onAddSet: () => void;
  onMoveSet?: (setId: string, direction: "up" | "down") => void;
  onDeleteSet?: (setId: string) => void;
};

type MenuActions = {
  canMoveUp: boolean;
  canMoveDown: boolean;
  onUp: () => void;
  onDown: () => void;
  onDelete: () => void;
};

function fieldsOf(row: SetTableRowModel): SetTableFields {
  return { kg: row.kg, reps: row.reps, km: row.km, time: row.time };
}

function sameFields(a: SetTableFields, b: SetTableFields): boolean {
  return a.kg === b.kg && a.reps === b.reps && a.km === b.km && a.time === b.time;
}

type ScrollPin = { y: number; top: number | null };

/** Прокрутка кадра, а не window: на телефоне лента живёт в .cv-app-main. */
function readScrollPin(): ScrollPin {
  const scroller = document.querySelector(".cv-app-main");
  return {
    y: window.scrollY,
    top: scroller instanceof HTMLElement ? scroller.scrollTop : null,
  };
}

function applyScrollPin(pin: ScrollPin) {
  const scroller = document.querySelector(".cv-app-main");
  if (scroller instanceof HTMLElement && pin.top != null && Math.abs(scroller.scrollTop - pin.top) > 0.5) {
    scroller.scrollTop = pin.top;
  }
  if (Math.abs(window.scrollY - pin.y) > 0.5) window.scrollTo(0, pin.y);
}

function chipClass(setType: string): string {
  if (setType === "warmup") return "gym-set-chip gym-set-chip--warm";
  if (setType === "working") return "gym-set-chip";
  return "gym-set-chip gym-set-chip--other";
}

function typeLabel(setType: string): string {
  return SET_TYPE_LABELS[setType as SetType] ?? "Рабочий";
}

function summaryOf(kind: ExerciseKind, fields: SetTableFields): string {
  if (kind === "cardio") {
    const parts = [fields.km ? `${fields.km} км` : null, fields.time ? `${fields.time} мин` : null].filter(
      Boolean,
    );
    return parts.join(" · ") || "—";
  }
  if (kind === "duration") return fields.time ? `${fields.time} мин` : "—";
  if (kind === "bodyweight") return fields.reps ? `${fields.reps} повт` : "—";
  const prefix = kind === "assisted" ? "−" : kind === "weighted_bw" ? "+" : "";
  if (!fields.kg && !fields.reps) return "—";
  return `${prefix}${fields.kg || "0"} × ${fields.reps || "0"}`;
}

export function SetTable({
  kind,
  barbell = false,
  rows,
  busy,
  addLabel,
  onFieldChange,
  onCommit,
  onLog,
  onCycleType,
  onAddSet,
  onMoveSet,
  onDeleteSet,
}: Props) {
  const withMenu = Boolean(onMoveSet && onDeleteSet);
  const persisted = rows.filter((row) => row.source === "set" && row.setId);
  const [preferred, setPreferred] = useState<string | null>(null);
  const [menuKey, setMenuKey] = useState<string | null>(null);
  const editorKey = pickEditorRowKey(rows, preferred);
  const menuRow = rows.find((row) => row.key === menuKey && row.setId) ?? null;

  return (
    <div className="gym-sets">
      <ul className="gym-sets__list">
        {rows.map((row) => (
          <SetTableRow
            key={row.key}
            kind={kind}
            barbell={barbell}
            row={row}
            busy={busy}
            editor={row.key === editorKey}
            onFocus={() => setPreferred(row.key)}
            onCloseEditor={() => setPreferred(null)}
            onFieldChange={onFieldChange}
            onCommit={onCommit}
            onLog={onLog}
            onCycleType={onCycleType}
            onOpenMenu={
              withMenu && row.source === "set" && row.setId ? () => setMenuKey(row.key) : null
            }
          />
        ))}
      </ul>
      <button
        type="button"
        disabled={busy}
        className="gym-sets__add"
        onClick={onAddSet}
      >
        {addLabel}
      </button>
      {menuRow && withMenu ? (
        <SetMenu
          row={menuRow}
          busy={busy}
          actions={{
            canMoveUp: persisted[0]?.setId !== menuRow.setId,
            canMoveDown: persisted.at(-1)?.setId !== menuRow.setId,
            onUp: () => onMoveSet?.(menuRow.setId!, "up"),
            onDown: () => onMoveSet?.(menuRow.setId!, "down"),
            onDelete: () => onDeleteSet?.(menuRow.setId!),
          }}
          onCycleType={() => onCycleType(menuRow)}
          onClose={() => setMenuKey(null)}
        />
      ) : null}
    </div>
  );
}

function SetTableRow({
  kind,
  barbell = false,
  row,
  busy,
  editor,
  onFocus,
  onCloseEditor,
  onFieldChange,
  onCommit,
  onLog,
  onCycleType,
  onOpenMenu,
}: {
  kind: ExerciseKind;
  barbell?: boolean;
  row: SetTableRowModel;
  busy?: boolean;
  editor: boolean;
  onFocus: () => void;
  onCloseEditor: () => void;
  onFieldChange: Props["onFieldChange"];
  onCommit: Props["onCommit"];
  onLog: Props["onLog"];
  onCycleType: Props["onCycleType"];
  onOpenMenu: (() => void) | null;
}) {
  const [fields, setFields] = useState<SetTableFields>(() => fieldsOf(row));
  const [pop, setPop] = useState(false);
  const [typing, setTyping] = useState<FieldKey | null>(null);
  const [typed, setTyped] = useState("");
  const [typeError, setTypeError] = useState<{ key: FieldKey; text: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pending = useRef<SetTableFields | null>(null);
  const pinRef = useRef<ScrollPin | null>(null);

  useLayoutEffect(() => {
    const pin = pinRef.current;
    if (!pin) return;
    pinRef.current = null;
    applyScrollPin(pin);
  });

  useEffect(() => {
    if (!typing) return;
    const field = inputRef.current;
    if (!field) return;
    field.focus({ preventScroll: true });
    return keepFieldVisible(field);
  }, [typing]);

  useEffect(() => {
    const next = fieldsOf(row);
    if (pending.current) {
      if (sameFields(pending.current, next)) pending.current = null;
      return;
    }
    setFields((prev) => (sameFields(prev, next) ? prev : next));
  }, [row]);

  const publish = (next: SetTableFields) => {
    pending.current = next;
    setFields(next);
    if (row.source === "draft" || row.extraId) onFieldChange(row, next);
    else if (row.setId) onCommit(row, next);
  };

  const applyPrevious = () => {
    const next = withPreviousValues(fields, row.previous);
    if (!next) return;
    publish(next);
  };

  const pinBeforeStep = (event: ReactPointerEvent<HTMLButtonElement>) => {
    // До фокуса: WebView внутри position:fixed кадра прокручивает кнопку к краю.
    const pin = readScrollPin();
    pinRef.current = pin;
    event.preventDefault();
    window.setTimeout(() => {
      if (pinRef.current !== pin) return;
      pinRef.current = null;
      applyScrollPin(pin);
    }, 0);
  };

  const step = (key: FieldKey, delta: number) => {
    if (!pinRef.current) pinRef.current = readScrollPin();
    publish({ ...fields, [key]: stepNumericField(fields[key], delta) });
  };

  const finishTyping = (key: FieldKey) => {
    const normalized = normalizeTypedField(key, typed);
    setTyping(null);
    if (normalized == null) {
      setTypeError({
        key,
        text: key === "reps" ? "Повторы — целое число больше нуля" : "Нужно число, запятая тоже подойдёт",
      });
      return;
    }
    setTypeError(null);
    if (normalized !== fields[key]) publish({ ...fields, [key]: normalized });
  };

  const summary = summaryOf(kind, fields);
  const label = typeLabel(row.setType);
  const hint = planHintLabel({
    completed: row.completed,
    weightKg: parseTableNumber(fields.kg),
    reps: parseTableNumber(fields.reps),
  });

  if (!editor) {
    return (
      <li className={`gym-set-line${row.completed ? " is-done" : ""}${row.pendingLocal ? " is-pending" : ""}`}>
        <button
          type="button"
          className="gym-set-line__main"
          disabled={busy}
          onClick={onFocus}
        >
          <span className="gym-set-line__n">{row.number}</span>
          <span className={chipClass(row.setType)}>{label}</span>
          <span className={`gym-set-line__mid${hint ? " text-[var(--muted)]" : ""}`}>{hint ?? summary}</span>
        </button>
        {onOpenMenu ? (
          <button
            type="button"
            className="gym-set-more"
            aria-label={`Действия подхода ${row.number}`}
            disabled={busy}
            onClick={onOpenMenu}
          >
            ⋮
          </button>
        ) : null}
        <button
          type="button"
          className={`gym-set-check${row.completed ? " is-on" : ""}${pop ? " is-pop" : ""}`}
          disabled={busy}
          aria-label={row.completed ? `Снять подход ${row.number}` : `Записать подход ${row.number}`}
          onClick={() => {
            if (!row.completed) setPop(true);
            onLog(row, fields);
          }}
        >
          {row.completed ? "✓" : ""}
        </button>
      </li>
    );
  }

  const spec = fieldsForKind(kind);
  const steps: { key: FieldKey; label: string; delta: number }[] = [];
  if (spec.usesWeight) steps.push({ key: "kg", label: "Килограммы", delta: 2.5 });
  if (spec.usesReps) steps.push({ key: "reps", label: "Повторения", delta: 1 });
  if (spec.usesDistance) steps.push({ key: "km", label: "Километры", delta: 0.1 });
  if (spec.usesDuration) steps.push({ key: "time", label: "Минуты", delta: 1 });
  const previousText = previousBannerText(row.previousLabel);
  const previousSame = previousAlreadyInFields(fields, row.previous);

  return (
    <li className={`gym-set-editor${row.pendingLocal ? " is-pending" : ""}`}>
      <div className="gym-set-editor__top">
        <button
          type="button"
          className={chipClass(row.setType)}
          disabled={busy}
          title={label}
          onClick={() => onCycleType(row)}
        >
          {label} · подход {row.number}
        </button>
        {onOpenMenu ? (
          <button
            type="button"
            className="gym-set-more"
            aria-label={`Действия подхода ${row.number}`}
            disabled={busy}
            onClick={onOpenMenu}
          >
            ⋮
          </button>
        ) : null}
      </div>
      {previousText ? (
        <button
          type="button"
          className={`gym-set-prev${previousSame ? " is-same" : ""}`}
          disabled={busy || previousSame}
          onClick={applyPrevious}
        >
          <span>Прошлый {previousText}</span>
          <span>подставить</span>
        </button>
      ) : null}
      {steps.map((item) => {
        const showUp =
          item.key === "kg" && isProgressionUp(kind, parseTableNumber(fields.kg), row.previousKg);
        return (
          <div key={item.key}>
            <p className="gym-set-label">
              <span>{item.label}</span>
              {item.key === "kg" ? (
                <i className={`gym-set-up${showUp ? "" : " is-off"}`} aria-hidden={showUp ? undefined : true}>
                  ↑ к прошлому
                </i>
              ) : null}
            </p>
            <div className="gym-stepper">
              <button
                type="button"
                aria-label={`Меньше, ${item.label}`}
                disabled={busy}
                onPointerDown={pinBeforeStep}
                onClick={() => step(item.key, -item.delta)}
              >
                −
              </button>
              <div className="gym-stepper__val">
                {typing === item.key ? (
                  <input
                    ref={inputRef}
                    className="gym-stepper__input"
                    inputMode={inputModeForColumn(item.key)}
                    enterKeyHint="done"
                    autoComplete="off"
                    aria-label={item.label}
                    aria-invalid={typeError?.key === item.key ? true : undefined}
                    value={typed}
                    onChange={(event) => {
                      setTyped(event.target.value);
                      setTypeError(null);
                    }}
                    onBlur={() => finishTyping(item.key)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") event.currentTarget.blur();
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    className="gym-stepper__edit"
                    aria-label={`Ввести ${item.label.toLowerCase()}, подход ${row.number}`}
                    disabled={busy}
                    onPointerDown={(event) => event.preventDefault()}
                    onClick={() => {
                      setTyping(item.key);
                      setTyped(fields[item.key] || "");
                      setTypeError(null);
                    }}
                  >
                    {fields[item.key] || "0"}
                  </button>
                )}
              </div>
              <button
                type="button"
                aria-label={`Больше, ${item.label}`}
                disabled={busy}
                onPointerDown={pinBeforeStep}
                onClick={() => step(item.key, item.delta)}
              >
                +
              </button>
            </div>
            {typeError?.key === item.key ? <p className="gym-set-error">{typeError.text}</p> : null}
            {item.key === "kg" ? <PlateHint kg={fields.kg} barbell={barbell} /> : null}
          </div>
        );
      })}
      <button
        type="button"
        className="gym-set-log"
        disabled={busy}
        onClick={() => {
          if (row.completed) {
            onCloseEditor();
            return;
          }
          setPop(true);
          onLog(row, fields);
        }}
      >
        <span className="gym-set-log__text">
          {row.completed ? "Готово" : summary === "—" ? "Записать подход" : `Записать ${summary}`}
        </span>
      </button>
    </li>
  );
}

/** Держит поле в видимой части окна, а не у низа длинной страницы, когда клавиатура сжимает экран. */
function PlateHint({ kg, barbell }: { kg: string; barbell: boolean }) {
  const [open, setOpen] = useState(barbell);
  const value = parseTableNumber(kg);
  const layout = value != null && value > 0 ? layoutPlates(value) : null;
  return (
    <div className="gym-plate">
      {layout && (barbell || open) ? <p className="gym-plate-hint">{formatPlateSide(layout)}</p> : null}
      {barbell ? null : (
        <button
          type="button"
          className="gym-plate-toggle"
          aria-pressed={open}
          onClick={() => setOpen((current) => !current)}
        >
          Блины
        </button>
      )}
    </div>
  );
}

function keepFieldVisible(field: HTMLElement): () => void {
  const place = () => {
    const viewport = window.visualViewport;
    const rect = field.getBoundingClientRect();
    const visibleTop = viewport?.offsetTop ?? 0;
    const visibleBottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
    if (
      fieldNeedsScroll({
        fieldTop: rect.top,
        fieldBottom: rect.bottom,
        visibleTop,
        visibleBottom,
      })
    ) {
      field.scrollIntoView({ block: "center", inline: "nearest" });
    }
  };
  const timer = window.setTimeout(place, 60);
  window.visualViewport?.addEventListener("resize", place);
  window.visualViewport?.addEventListener("scroll", place);
  window.addEventListener("resize", place);
  return () => {
    window.clearTimeout(timer);
    window.visualViewport?.removeEventListener("resize", place);
    window.visualViewport?.removeEventListener("scroll", place);
    window.removeEventListener("resize", place);
  };
}

function SetMenu({
  row,
  busy,
  actions,
  onCycleType,
  onClose,
}: {
  row: SetTableRowModel;
  busy?: boolean;
  actions: MenuActions;
  onCycleType: () => void;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const run = (fn: () => void) => {
    onClose();
    fn();
  };

  if (!mounted) return null;

  // Вне сцены: её transform и overflow не запирают меню под таймер отдыха.
  const root = document.querySelector(".cv-app-frame") ?? document.documentElement;
  return createPortal(
    <>
      <button type="button" className="gym-set-sheet__backdrop" aria-label="Закрыть меню" onClick={onClose} />
      <div className="gym-set-sheet" role="dialog" aria-label={`Подход ${row.number}`}>
        <div className="gym-set-sheet__handle" aria-hidden />
        <p className="gym-set-sheet__title">
          Подход {row.number} · {typeLabel(row.setType).toLowerCase()}
        </p>
        <button type="button" disabled={!actions.canMoveUp || busy} onClick={() => run(actions.onUp)}>
          Выше
        </button>
        <button type="button" disabled={!actions.canMoveDown || busy} onClick={() => run(actions.onDown)}>
          Ниже
        </button>
        <button type="button" disabled={busy} onClick={() => run(onCycleType)}>
          Тип: {typeLabel(row.setType).toLowerCase()}
        </button>
        <button type="button" className="is-danger" disabled={busy} onClick={() => run(actions.onDelete)}>
          Удалить подход
        </button>
      </div>
    </>,
    root,
  );
}
