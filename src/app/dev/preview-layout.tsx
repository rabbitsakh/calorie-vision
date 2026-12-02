import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { shouldHidePreviewPage } from "@/lib/preview-gate";
import "@/styles/app-screens.css";
import "@/styles/chests.css";

/**
 * Запасной notFound(), если запрос к /dev или /e2e дошёл до рендера.
 * Публичный хост обычно отсекается раньше, в middleware, и получает 404.
 * Прямой loopback оставлен: CI гоняет Playwright против `next start` на 127.0.0.1.
 */
export async function PreviewLayout({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV === "production") {
    const incoming = await headers();
    if (
      shouldHidePreviewPage({
        nodeEnv: process.env.NODE_ENV,
        host: incoming.get("host"),
        forwardedHost: incoming.get("x-forwarded-host"),
      })
    ) {
      notFound();
    }
  }
  return children;
}
