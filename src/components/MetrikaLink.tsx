"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { trackMetrikaGoal } from "@/lib/yandex-metrika";

type Props = {
  href: string;
  goal: string;
  className?: string;
  children: ReactNode;
  /** Внешняя ссылка: новая вкладка, без Next Link. */
  external?: boolean;
  ariaLabel?: string;
};

/** Ссылка с целью Метрики. Переход не отменяется. */
export function MetrikaLink({ href, goal, className, children, external, ariaLabel }: Props) {
  const onClick = () => {
    trackMetrikaGoal(goal);
  };

  if (external) {
    return (
      <a
        href={href}
        className={className}
        aria-label={ariaLabel}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onClick}
      >
        {children}
      </a>
    );
  }

  return (
    <Link href={href} className={className} aria-label={ariaLabel} onClick={onClick}>
      {children}
    </Link>
  );
}
