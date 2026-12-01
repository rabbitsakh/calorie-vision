"use client";

type RevealStubProps = {
  actionLabel: string;
  onShow: () => void;
  testId?: string;
};

/** Тихая заглушка вместо спрятанного раздела. Сам раздел из кода не удаляется. */
export function RevealStub({ actionLabel, onShow, testId }: RevealStubProps) {
  return (
    <div
      className="rounded-2xl border border-dashed border-[var(--border-quiet)] bg-[var(--card)] px-4 py-3"
      data-testid={testId}
    >
      <p className="text-sm text-[var(--muted-strong)]">Откроется после первой записи</p>
      <button
        type="button"
        className="btn btn-secondary mt-2 min-h-11 px-4 text-sm font-semibold"
        onClick={onShow}
      >
        {actionLabel}
      </button>
    </div>
  );
}
