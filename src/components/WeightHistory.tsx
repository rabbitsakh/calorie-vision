"use client";

import { useCallback, useEffect, useState } from "react";
import { isLikelyOfflineError } from "@/lib/connectivity";
import { formatDateWords, formatTimeShort } from "@/lib/dates";
import { formatSignedKg } from "@/lib/diet";
import { notifyDietTargetsChanged } from "@/lib/diet-refresh";
import { withBasePath } from "@/lib/paths";
import { groupWeightEntriesByDate } from "@/lib/weight-entries";
import { trackWeightLoggedGoal } from "@/lib/metrika-funnel";
import {
  formatWeightDayConflictPrompt,
  isWeightDayConflictPayload,
} from "@/lib/weight-day-conflict";
import { enqueueWeightDraft } from "@/lib/weight-draft-queue";
import { Mascot } from "@/components/Mascot";
import { SceneSkeleton } from "@/components/SceneSkeleton";
import { MASCOT_COPY } from "@/lib/mascot-copy";

type WeightEntryRow = {
  id: string;
  date: string;
  weightKg: number;
  note?: string | null;
  measuredAt: string;
};

type WeightsResponse = {
  entries: WeightEntryRow[];
  firstWeightKg: number | null;
  currentWeightKg: number | null;
  weightChangeKg: number | null;
  error?: string;
};

type WeightHistoryProps = {
  refreshKey: number;
  timezone?: string | null;
  onChanged?: () => void;
};

function WeightUndoToast({ label, onUndo, onExpired }: { label: string; onUndo: () => void; onExpired: () => void }) {
  useEffect(() => {
    const t = setTimeout(onExpired, 4000);
    return () => clearTimeout(t);
  }, [onExpired]);
  return (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--accent-ink)] px-4 py-3 text-sm text-white">
      <span>Удалено: {label}</span>
      <button type="button" className="rounded-lg bg-white/20 px-3 py-1 text-xs font-semibold hover:bg-white/30" onClick={onUndo}>
        Отменить
      </button>
    </div>
  );
}

function TrashIcon() {
  return (
    <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14H6L5 6" />
      <path d="M10 11v6M14 11v6" />
      <path d="M9 6V4h6v2" />
    </svg>
  );
}

export function WeightHistory({ refreshKey, timezone, onChanged }: WeightHistoryProps) {
  const [data, setData] = useState<WeightsResponse | null>(null);
  const [weightInput, setWeightInput] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState(20);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; label: string } | null>(null);
  const [pendingConflict, setPendingConflict] = useState<{
    existingKg: number;
    nextKg: number;
    dateKey: string;
    measuredAt: string;
    note: string | null;
  } | null>(null);

  const load = useCallback(async (currentLimit = limit) => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(withBasePath(`/api/weights?limit=${currentLimit}`));
      const payload = (await response.json()) as WeightsResponse;
      if (!response.ok) {
        throw new Error(payload.error ?? "Не удалось загрузить вес");
      }
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка загрузки");
    } finally {
      setLoading(false);
    }
  }, [limit]);

  useEffect(() => {
    void load(limit);
  }, [refreshKey, limit, load]);

  async function postWeight(options: {
    dateKey: string;
    weightKg: number;
    measuredAt: string;
    note: string | null;
    confirmReplace?: boolean;
  }) {
    const response = await fetch(withBasePath("/api/weights"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date: options.dateKey,
        weightKg: options.weightKg,
        measuredAt: options.measuredAt,
        note: options.note,
        confirmReplace: options.confirmReplace === true,
      }),
    });
    const payload = (await response.json()) as { error?: string };
    return { response, payload };
  }

  async function finishSaveOk() {
    setWeightInput("");
    setNoteInput("");
    setPendingConflict(null);
    trackWeightLoggedGoal();
    await load();
    notifyDietTargetsChanged();
    onChanged?.();
  }

  async function saveWeight(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setPendingConflict(null);

    const now = new Date();
    const dateKey = timezone
      ? (() => {
          const parts = new Intl.DateTimeFormat("en-CA", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            timeZone: timezone,
          }).formatToParts(now);
          const m = Object.fromEntries(parts.map((p) => [p.type, p.value]));
          return `${m.year}-${m.month}-${m.day}`;
        })()
      : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const weightKg = Number(weightInput);
    const measuredAt = now.toISOString();
    const note = noteInput.trim() || null;

    try {
      const { response, payload } = await postWeight({
        dateKey,
        weightKg,
        measuredAt,
        note,
      });
      if (response.status === 409 && isWeightDayConflictPayload(payload)) {
        setPendingConflict({
          existingKg: payload.conflict.weightKg,
          nextKg: weightKg,
          dateKey,
          measuredAt,
          note,
        });
        return;
      }
      if (!response.ok) {
        throw new Error(payload.error ?? "Не удалось сохранить вес");
      }
      await finishSaveOk();
    } catch (err) {
      if (isLikelyOfflineError(err)) {
        enqueueWeightDraft({ date: dateKey, weightKg, measuredAt, note });
        setWeightInput("");
        setNoteInput("");
        setError("Не удалось отправить — вес сохранён в очередь на устройстве");
      } else {
        setError(err instanceof Error ? err.message : "Ошибка сохранения");
      }
    } finally {
      setSaving(false);
    }
  }

  async function confirmReplaceWeight() {
    if (!pendingConflict) return;
    setSaving(true);
    setError(null);
    const { dateKey, nextKg, measuredAt, note } = pendingConflict;
    try {
      const { response, payload } = await postWeight({
        dateKey,
        weightKg: nextKg,
        measuredAt,
        note,
        confirmReplace: true,
      });
      if (!response.ok) {
        throw new Error(payload.error ?? "Не удалось сохранить вес");
      }
      await finishSaveOk();
    } catch (err) {
      if (isLikelyOfflineError(err)) {
        enqueueWeightDraft({
          date: dateKey,
          weightKg: nextKg,
          measuredAt,
          note,
          confirmReplace: true,
        });
        setWeightInput("");
        setNoteInput("");
        setPendingConflict(null);
        setError("Не удалось отправить — вес сохранён в очередь на устройстве");
      } else {
        setError(err instanceof Error ? err.message : "Ошибка сохранения");
      }
    } finally {
      setSaving(false);
    }
  }

  async function performDelete(id: string) {
    setDeletingId(id);
    try {
      const response = await fetch(withBasePath(`/api/weights?id=${encodeURIComponent(id)}`), {
        method: "DELETE",
      });
      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? "Не удалось удалить запись");
      }
      await load(limit);
      notifyDietTargetsChanged();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка удаления");
    } finally {
      setDeletingId(null);
    }
  }

  function requestDelete(id: string, label: string) {
    // Optimistically hide entry
    setData((prev) => prev ? { ...prev, entries: prev.entries.filter((e) => e.id !== id) } : prev);
    setPendingDelete({ id, label });
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    const { id } = pendingDelete;
    setPendingDelete(null);
    await performDelete(id);
  }

  function undoDelete() {
    setPendingDelete(null);
    void load(limit); // restore
  }

  const grouped = groupWeightEntriesByDate(data?.entries ?? []);
  const spark = [...(data?.entries ?? [])]
    .slice()
    .reverse()
    .slice(-12);
  const sparkMin = spark.length ? Math.min(...spark.map((e) => e.weightKg)) : 0;
  const sparkMax = spark.length ? Math.max(...spark.map((e) => e.weightKg)) : 1;
  const sparkSpan = Math.max(0.4, sparkMax - sparkMin);
  const sparkPoints = spark
    .map((entry, index) => {
      const x = spark.length === 1 ? 50 : (index / (spark.length - 1)) * 100;
      const y = 18 - ((entry.weightKg - sparkMin) / sparkSpan) * 16;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <section className="weight-page-block p-4 md:p-5">
      <div className="flex flex-col gap-5">
        <form className="flex flex-col gap-3" onSubmit={saveWeight}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="field flex-1">
              <label htmlFor="weight-now">Вес сейчас, кг</label>
              <input
                id="weight-now"
                type="number"
                inputMode="decimal"
                min="20"
                max="300"
                step="0.1"
                placeholder="78.5"
                value={weightInput}
                disabled={saving}
                autoFocus={!loading && (data?.entries.length ?? 0) === 0}
                onChange={(event) => setWeightInput(event.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "Сохраняем…" : "Добавить измерение"}
            </button>
          </div>
          <div className="field">
            <label htmlFor="weight-note">Заметка (необязательно)</label>
            <input
              id="weight-note"
              type="text"
              maxLength={200}
              placeholder="После тренировки, утро натощак…"
              value={noteInput}
              disabled={saving}
              onChange={(event) => setNoteInput(event.target.value)}
            />
          </div>
          {pendingConflict ? (
            <div
              className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-950"
              role="status"
            >
              <p className="font-medium">
                {formatWeightDayConflictPrompt(
                  pendingConflict.existingKg,
                  pendingConflict.nextKg,
                )}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-primary text-sm"
                  disabled={saving}
                  onClick={() => void confirmReplaceWeight()}
                >
                  {saving ? "Сохраняем…" : "Заменить"}
                </button>
                <button
                  type="button"
                  className="btn-quiet text-sm"
                  disabled={saving}
                  onClick={() => setPendingConflict(null)}
                >
                  Отмена
                </button>
              </div>
            </div>
          ) : null}
        </form>

        <div className="d3-card">
          <p className="ds-meta">Вес</p>
          <div className="d3-weight-head mt-1">
            <p className="d3-weight-value">
              <span className="ds-number-xl">
                {data?.currentWeightKg != null ? `${data.currentWeightKg}` : "—"}
              </span>
              {data?.currentWeightKg != null ? <span className="d3-weight-unit">кг</span> : null}
            </p>
            <span className={`d3-weight-badge ${(data?.weightChangeKg ?? 0) < 0 ? "is-loss" : "is-neutral"}`}>
              {data?.weightChangeKg != null ? formatSignedKg(data.weightChangeKg) : "с начала —"}
            </span>
          </div>
          {spark.length >= 2 ? (
            <svg viewBox="0 0 100 20" className="mt-3 h-10 w-full" role="img" aria-label="Последние измерения веса">
              <polyline
                fill="none"
                stroke="var(--accent)"
                strokeWidth="3"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={sparkPoints}
              />
            </svg>
          ) : (
            <p className="mt-3 text-sm text-[var(--muted)]">Мало точек для линии — добавьте ещё измерение.</p>
          )}
        </div>

        {/* Undo toast */}
        {pendingDelete ? (
          <WeightUndoToast
            label={pendingDelete.label}
            onUndo={undoDelete}
            onExpired={() => void confirmDelete()}
          />
        ) : null}

        <div>
          <h2 className="text-lg font-bold">Последние измерения</h2>
          {loading ? <div className="mt-3"><SceneSkeleton inline label="Загрузка веса…" /></div> : null}

          {!loading && grouped.length === 0 && !pendingDelete ? (
            <div className="mt-4 flex flex-col items-center gap-2 rounded-2xl border border-dashed border-[rgba(13,115,119,0.14)] px-4 py-8 text-center text-[var(--muted)]">
              <Mascot pose="empty" size="sm" title={MASCOT_COPY.emptyWeight.title} entrance />
              <p className="font-medium text-[var(--muted-strong)]">{MASCOT_COPY.emptyWeight.headline}</p>
              <p className="max-w-xs text-sm">{MASCOT_COPY.emptyWeight.body}</p>
              <button
                type="button"
                className="btn btn-secondary mt-1 text-sm"
                onClick={() => document.getElementById("weight-now")?.focus()}
              >
                Ввести вес
              </button>
            </div>
          ) : null}

          <div className="mt-4 flex flex-col gap-3">
            {grouped.map(({ date, items }) => (
              <div key={date}>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                  {formatDateWords(date)}
                </p>
                <ul className="flex flex-col gap-1.5">
                  {items.map((entry) => (
                    <li
                      key={entry.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[rgba(13,115,119,0.08)] bg-[var(--surface-mist)] px-4 py-2.5"
                    >
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <div className="flex items-baseline gap-3">
                          <p className="font-semibold">{entry.weightKg} кг</p>
                          <p className="text-xs text-[var(--muted)]">
                            {formatTimeShort(entry.measuredAt, timezone)}
                          </p>
                        </div>
                        {entry.note ? (
                          <p className="truncate text-xs text-[var(--muted)]">{entry.note}</p>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        className="rounded-lg p-1.5 text-[var(--muted)] transition hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                        title="Удалить"
                        aria-label="Удалить"
                        disabled={deletingId === entry.id}
                        onClick={() => requestDelete(entry.id, `${entry.weightKg} кг`)}
                      >
                        <TrashIcon />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {/* Load more */}
          {(data?.entries.length ?? 0) >= limit ? (
            <button
              type="button"
              className="mt-3 text-sm text-[var(--accent)] hover:underline"
              onClick={() => setLimit((l) => l + 20)}
            >
              Показать ещё…
            </button>
          ) : null}
        </div>

        {error ? <p className="text-sm text-red-600">{error}</p> : null}
      </div>
    </section>
  );
}
