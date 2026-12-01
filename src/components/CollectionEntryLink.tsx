"use client";

import Link from "next/link";
import { RevealStub } from "@/components/RevealStub";
import { saveReveal, useCalmPrefs } from "@/components/use-calm-prefs";
import { withBasePath } from "@/lib/paths";

/** Вход в коллекцию из полоски сундука и из «Моего пути». */
export function CollectionEntryLink({
  className = "",
  children = "Коллекция",
}: {
  className?: string;
  children?: string;
}) {
  const { revealWardrobe } = useCalmPrefs();
  if (revealWardrobe === false) {
    return (
      <RevealStub
        actionLabel="Показать сейчас"
        testId="wardrobe-reveal"
        onShow={() => void saveReveal("wardrobe")}
      />
    );
  }
  return (
    <Link
      href={withBasePath("/collection")}
      data-testid="collection-entry"
      className={`inline-flex min-h-11 items-center text-sm font-semibold text-[var(--accent-ink)] underline-offset-2 hover:underline ${className}`}
    >
      {children}
    </Link>
  );
}
