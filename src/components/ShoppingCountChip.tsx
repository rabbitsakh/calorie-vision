"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { toDateKey } from "@/lib/dates";
import { countUnchecked, loadList, SHOPPING_LIST_CHANGED_EVENT } from "@/lib/shopping-list";
import { withBasePath } from "@/lib/paths";

type ShoppingCountChipProps = {
  /** Prefer selected date when linking into Plan shopping. */
  date?: string;
};

/** Soft unchecked shopping count for habits header — links to Plan #shopping. */
export function ShoppingCountChip({ date }: ShoppingCountChipProps) {
  const { data: session } = useSession();
  const userId = session?.user?.id ?? null;
  const [count, setCount] = useState(0);

  useEffect(() => {
    let cancelled = false;

    function fromLocal() {
      setCount(countUnchecked(loadList({ userId })));
    }

    fromLocal();

    void (async () => {
      if (!userId) return;
      try {
        const resp = await fetch(withBasePath("/api/shopping-list"), { cache: "no-store" });
        if (!resp.ok || cancelled) return;
        const data = (await resp.json()) as { items?: Array<{ checked?: boolean }> };
        const items = Array.isArray(data.items) ? data.items : [];
        if (!cancelled) {
          setCount(items.filter((i) => !i.checked).length);
        }
      } catch {
        // local already set
      }
    })();

    function onStorage(event: StorageEvent) {
      if (event.key?.includes("cv-shopping-list")) fromLocal();
    }
    function onChanged() {
      fromLocal();
    }
    window.addEventListener("storage", onStorage);
    window.addEventListener(SHOPPING_LIST_CHANGED_EVENT, onChanged);
    return () => {
      cancelled = true;
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SHOPPING_LIST_CHANGED_EVENT, onChanged);
    };
  }, [userId]);

  if (count <= 0) return null;

  const dateKey = date && date.length >= 10 ? date : toDateKey(new Date());
  const href = withBasePath(`/plan?date=${encodeURIComponent(dateKey)}#shopping`);

  return (
    <Link
      href={href}
      className="ml-1.5 inline-flex items-center rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 text-[length:var(--type-caption-size)] font-semibold tabular-nums text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]/80"
      onClick={(e) => e.stopPropagation()}
    >
      покупки {count}
    </Link>
  );
}
