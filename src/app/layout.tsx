import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { AppVersion } from "@/components/AppVersion";
import { InfiniteMotionGate } from "@/components/InfiniteMotionGate";
import { LiveAnnouncer } from "@/components/ds/ui";
import { MotionBudgetHost } from "@/components/MotionBudgetHost";
import { ThemeSync } from "@/components/ThemeSync";
import { THEME_COLOR_DARK, THEME_COLOR_LIGHT, themeBootSource } from "@/lib/ui-prefs";
import { PageFallback } from "@/components/PageFallback";
import { CookieConsentBanner } from "@/components/CookieConsentBanner";
import { ServiceWorkerRegistrar } from "@/components/ServiceWorkerRegistrar";
import { StaleServerActionReload } from "@/components/StaleServerActionReload";
import { Providers } from "@/components/Providers";
import { YandexMetrikaGate } from "@/components/YandexMetrikaGate";
import { bodyFont, displayFont } from "@/lib/app-fonts";
import {
  DEFAULT_OG_IMAGE,
  OG_HEIGHT,
  OG_WIDTH,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_TITLE,
} from "@/lib/seo";
import { getSiteOrigin } from "@/lib/site-url";
import { resolveMetrikaId } from "@/lib/yandex-metrika";
import "./globals.css";
import "./landing-b.css";

const siteOrigin = getSiteOrigin();

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title: {
    default: SITE_TITLE,
    template: `%s · ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    "калории по фото",
    "счётчик калорий",
    "КБЖУ",
    "дневник питания",
    "распознавание еды",
    "Calorie Vision",
  ],
  authors: [{ name: SITE_NAME, url: siteOrigin }],
  creator: SITE_NAME,
  // title, description и url задаёт каждая страница: иначе og:title и canonical
  // всех маршрутов склеиваются с главной.
  openGraph: {
    type: "website",
    locale: "ru_RU",
    siteName: SITE_NAME,
    images: [
      {
        url: DEFAULT_OG_IMAGE,
        width: OG_WIDTH,
        height: OG_HEIGHT,
        alt: SITE_TITLE,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    images: [DEFAULT_OG_IMAGE],
  },
  robots: {
    index: true,
    follow: true,
  },
  appleWebApp: {
    capable: true,
    title: "Calorie Vision",
    statusBarStyle: "black-translucent",
  },
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-120.png", type: "image/png", sizes: "120x120" },
      { url: "/favicon.png", type: "image/png", sizes: "192x192" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Keep pinch-zoom for a11y on the web. Capacitor shell locks maximum-scale
  // at runtime (see CapacitorNativeViewport) so focus on portion/set fields
  // never auto-zooms inside the APK WebView.
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_COLOR_LIGHT },
    { media: "(prefers-color-scheme: dark)", color: THEME_COLOR_DARK },
  ],
  colorScheme: "light dark",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const metrikaId = resolveMetrikaId(
    process.env.YANDEX_METRIKA_ID,
    process.env.NEXT_PUBLIC_YANDEX_METRIKA_ID,
  );

  return (
    <html lang="ru" className={`${bodyFont.variable} ${displayFont.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootSource() }} />
        {/* Yandex / browsers: SVG + 120×120 PNG + classic favicon.ico */}
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="icon" href="/favicon-120.png" type="image/png" sizes="120x120" />
        <link rel="icon" href="/favicon.png?v=2.2.1" type="image/png" sizes="192x192" />
        <link rel="apple-touch-icon" href="/apple-icon.png?v=2.2.1" sizes="180x180" />
      </head>
      <body className={bodyFont.className}>
        <Providers>
          <InfiniteMotionGate />
          <ThemeSync />
          <MotionBudgetHost />
          <LiveAnnouncer />
          <Suspense fallback={<PageFallback />}>{children}</Suspense>
        </Providers>
        {metrikaId ? <YandexMetrikaGate counterId={metrikaId} /> : null}
        <CookieConsentBanner />
        <StaleServerActionReload />
        <ServiceWorkerRegistrar />
        <AppVersion />
      </body>
    </html>
  );
}
