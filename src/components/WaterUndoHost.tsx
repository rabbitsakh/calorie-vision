"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { notifyWaterLogged } from "@/lib/open-water-quick";
import { withBasePath } from "@/lib/paths";
import { applyOptimisticWater, setOptimisticWaterTotal } from "@/lib/ration-day-cache-optimistic";
import { removeWaterDraft } from "@/lib/water-draft-queue";
import { announce, cancelledMessage } from "@/lib/live-announce";
import { planWaterUndo, WATER_UNDO_MS, waterCacheAfterUndo, waterUndoLabel } from "@/lib/water-undo";

export type WaterUndoInput = {
  ml: number;
  date: string;
  serverId?: string;
  draftId?: string;
};

type PendingUndo = WaterUndoInput & { token: number };

let current: PendingUndo | null = null;
let token = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function showWaterUndo(input: WaterUndoInput): void {
  token += 1;
  const mine = token;
  current = { ...input, token: mine };
  emit();
  window.setTimeout(() => {
    if (current?.token !== mine) return;
    current = null;
    emit();
  }, WATER_UNDO_MS);
}

export function WaterUndoHost() {
  const [undo, setUndo] = useState<PendingUndo | null>(null);

  useEffect(() => {
    const sync = () => setUndo(current);
    sync();
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);

  if (!undo || typeof document === "undefined") return null;
  const label = waterUndoLabel(undo.ml);
  const [amount, action] = label.split(" · ");

  return createPortal(
    <div className="water-undo" role="status">
      <span className="tabular-nums">{amount}</span>
      <button
        type="button"
        className="water-undo__action"
        onClick={() => {
          const plan = planWaterUndo({ serverId: undo.serverId, draftId: undo.draftId });
          const snapshot = undo;
          current = null;
          emit();
          if (!plan) return;
          void applyWaterUndo(snapshot, plan.kind);
        }}
      >
        {action}
      </button>
    </div>,
    document.body,
  );
}

async function applyWaterUndo(undo: PendingUndo, kind: "server" | "queue"): Promise<void> {
  if (kind === "queue" && undo.draftId) {
    removeWaterDraft(undo.draftId);
    applyOptimisticWater(undo.date, -undo.ml);
    notifyWaterLogged();
    announce(cancelledMessage());
    return;
  }
  if (!undo.serverId) return;
  try {
    const resp = await fetch(withBasePath("/api/water"), {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: undo.serverId }),
    });
    if (!resp.ok) return;
    announce(cancelledMessage());
    const data = (await resp.json()) as { totalMl?: number; target?: number; date?: string };
    const date = data.date || undo.date;
    if (typeof data.totalMl === "number") {
      setOptimisticWaterTotal(date, waterCacheAfterUndo({
        kind: "server",
        previousTotal: 0,
        ml: undo.ml,
        serverTotal: data.totalMl,
      }), { target: data.target });
    } else {
      applyOptimisticWater(date, -undo.ml);
    }
    notifyWaterLogged();
  } catch {
    // сеть вернётся — стакан останется, пользователь увидит его в списке
  }
}
