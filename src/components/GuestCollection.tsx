"use client";

import Link from "next/link";
import { SakhalinPath } from "@/components/SakhalinPath";
import { COLLECTION_SETS, baseItems } from "@/lib/collection-sets";
import { withBasePath } from "@/lib/paths";

/** Витрина без запросов к данным пользователя. */
export function GuestCollection() {
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-3 py-4 pb-28">
      <div>
        <p className="ds-eyebrow">Коллекция</p>
        <h2 className="font-display mt-2 text-xl font-semibold tracking-tight text-[var(--foreground)]">
          Собирай наборы за дни с едой и залом
        </h2>
      </div>
      {COLLECTION_SETS.map((set) => {
        const items = baseItems(set.key);
        return (
          <article key={set.key} className="ds-card p-4">
            <h3 className="font-display text-base font-semibold text-[var(--foreground)]">{set.title}</h3>
            <ul className="mt-3 grid grid-cols-4 gap-2">
              {items.map((item) => (
                <li key={item.key}>
                  <span className="guest-collection-cell" aria-hidden="true" title={item.title}>
                    <span className="guest-collection-silhouette" />
                  </span>
                  <span className="sr-only">{item.title}</span>
                </li>
              ))}
            </ul>
          </article>
        );
      })}
      <SakhalinPath totalDays={0} ownedKeys={[]} />
      <div className="flex flex-col gap-2 sm:flex-row">
        <Link href={withBasePath("/login")} className="ds-btn ds-btn--primary inline-flex min-h-11 items-center justify-center">
          Войти
        </Link>
        <Link href={withBasePath("/try")} className="ds-btn ds-btn--secondary inline-flex min-h-11 items-center justify-center">
          Попробовать без входа
        </Link>
      </div>
    </section>
  );
}
