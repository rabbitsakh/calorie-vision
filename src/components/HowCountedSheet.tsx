"use client";

import { useState } from "react";
import { Sheet } from "@/components/ds/ui";
import { howCountedLines } from "@/lib/how-counted";

export function HowCountedButton({ className = "" }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={`inline-flex min-h-11 items-center px-1 text-sm font-semibold text-[var(--accent-ink)] underline-offset-2 hover:underline ${className}`}
        onClick={() => setOpen(true)}
      >
        Как считается
      </button>
      <HowCountedSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function HowCountedSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const lines = howCountedLines();
  return (
    <Sheet open={open} onClose={onClose} title="Как считается" testId="how-counted-sheet">
      <ul className="flex flex-col gap-3">
        {lines.map((line) => (
          <li key={line.id}>
            <p className="text-sm font-semibold text-[var(--foreground)]">{line.title}</p>
            <p className="mt-0.5 text-sm leading-snug text-[var(--muted-strong)]">{line.text}</p>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
