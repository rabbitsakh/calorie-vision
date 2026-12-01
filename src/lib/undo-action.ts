"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export const UNDO_ACTION_MS = 5000;

export type UndoTicket<T> = {
  id: string;
  label: string;
  payload: T;
  expiresAt: number;
  offlineQueueIds: string[];
};

export function openUndo<T>(
  input: {
    label: string;
    payload: T;
    now?: number;
    offlineQueueIds?: string[];
    id?: string;
  },
  ms = UNDO_ACTION_MS,
): UndoTicket<T> {
  const now = input.now ?? Date.now();
  return {
    id: input.id ?? `undo-${now}`,
    label: input.label,
    payload: input.payload,
    expiresAt: now + ms,
    offlineQueueIds: input.offlineQueueIds ?? [],
  };
}

/** Повторная правка оставляет прошлую как есть и открывает новое окно отмены. */
export function replaceUndo<T>(
  current: UndoTicket<T> | null,
  next: UndoTicket<T>,
  now: number,
): { commit: UndoTicket<T> | null; current: UndoTicket<T> } {
  const alive = tickUndo(current, now);
  return { commit: alive, current: next };
}

export function tickUndo<T>(current: UndoTicket<T> | null, now: number): UndoTicket<T> | null {
  if (!current) return null;
  if (now >= current.expiresAt) return null;
  return current;
}

/** Офлайн-правка отменяется снятием с очереди, а не новым запросом. */
export function undoTargetsQueue(ticket: { offlineQueueIds: string[] }): boolean {
  return ticket.offlineQueueIds.length > 0;
}

export function useUndoAction<T>(ms = UNDO_ACTION_MS) {
  const [ticket, setTicket] = useState<UndoTicket<T> | null>(null);
  const ticketRef = useRef<UndoTicket<T> | null>(null);
  ticketRef.current = ticket;

  useEffect(() => {
    if (!ticket) return;
    const left = ticket.expiresAt - Date.now();
    if (left <= 0) {
      setTicket(null);
      return;
    }
    const id = window.setTimeout(() => {
      setTicket((current) => (tickUndo(current, Date.now()) ? current : null));
    }, left);
    return () => window.clearTimeout(id);
  }, [ticket]);

  const push = useCallback(
    (input: { label: string; payload: T; offlineQueueIds?: string[] }) => {
      const next = openUndo(input, ms);
      setTicket((current) => replaceUndo(current, next, Date.now()).current);
    },
    [ms],
  );

  const undo = useCallback(() => {
    const current = tickUndo(ticketRef.current, Date.now());
    setTicket(null);
    return current;
  }, []);

  const dismiss = useCallback(() => setTicket(null), []);

  return { ticket, push, undo, dismiss };
}
