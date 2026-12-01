"use client";

import { useState, type ReactNode } from "react";
import { chartAriaLabel } from "@/lib/chart-a11y";

export function ChartFrame({
  title,
  points,
  children,
}: {
  title: string;
  points: readonly { label: string; value: string }[];
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const label = chartAriaLabel(title, points);
  return (
    <div>
      <div role="img" aria-label={label}>
        {children}
      </div>
      <button
        type="button"
        className="mt-2 inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-[var(--accent-ink)]"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        Таблица
      </button>
      {open ? (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left text-sm tabular-nums">
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr className="text-[var(--muted)]">
                <th className="py-1 pr-3 font-semibold">День</th>
                <th className="py-1 font-semibold">Значение</th>
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr key={`${point.label}-${point.value}`} className="border-t border-[var(--border-quiet)]">
                  <td className="py-1.5 pr-3">{point.label}</td>
                  <td className="py-1.5">{point.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
