import { NextResponse, type NextRequest } from "next/server";
import {
  NEXT_ACTION_REJECTION,
  isNextActionProbe,
  isPreviewPath,
  previewAccessFromHeaders,
  shouldHidePreviewPage,
} from "@/lib/preview-gate";

/** Несуществующий путь: ответ — обычная not-found страница со статусом 404. */
const CLOSED_PREVIEW_PATH = "/__closed-preview";

/**
 * Сканеры шлют POST с заголовком Next-Action на любые пути.
 * Server action в приложении нет, и Next иначе логирует failed-to-find-server-action.
 * Ответ отдаём сразу, до обработчика действия.
 *
 * Публичные /dev и /e2e уводим на not-found. Исключение — заголовок Host
 * с loopback (Playwright бьёт в next start на 127.0.0.1), не адрес сокета.
 * nginx проксирует на 127.0.0.1, но ставит Host: calorievision.ru — это 404.
 */
export function middleware(request: NextRequest) {
  if (isNextActionProbe(request.headers.get("next-action"))) {
    return new NextResponse(NEXT_ACTION_REJECTION.body, {
      status: NEXT_ACTION_REJECTION.status,
      headers: NEXT_ACTION_REJECTION.headers,
    });
  }

  if (
    isPreviewPath(request.nextUrl.pathname) &&
    shouldHidePreviewPage(previewAccessFromHeaders(process.env.NODE_ENV, request.headers))
  ) {
    const url = request.nextUrl.clone();
    url.pathname = CLOSED_PREVIEW_PATH;
    url.search = "";
    return NextResponse.rewrite(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
