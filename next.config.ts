import { withSentryConfig } from "@sentry/nextjs";
import type { NextConfig } from "next";
import { readBuildStamp } from "./src/lib/read-build-identity.ts";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const buildStamp = readBuildStamp();
const appVersion = buildStamp.version;
const appCommit = buildStamp.commit ?? "";

console.info(`Calorie Vision v${appVersion}${buildStamp.commit ? ` (${buildStamp.commit})` : ""}`);

/** Parallel webpack workers — default 2 fits ~4c/8 GB; override with NEXT_BUILD_CPUS=1 on tight VPS. */
const buildCpus = Number.parseInt(process.env.NEXT_BUILD_CPUS ?? "2", 10);

/** Build into a side dir (deploy zero-downtime), then atomically swap onto `.next`. */
const distDir = process.env.NEXT_DIST_DIR?.trim() || ".next";

/**
 * Превью /dev и /e2e не входят в боевую сборку.
 * Смоук Playwright собирает прод-сервер и открывает эти страницы — ему нужен флаг.
 */
const includeDevPages =
  process.env.CV_INCLUDE_PREVIEW_PAGES === "1" || process.env.NODE_ENV !== "production";

const nextConfig = {
  pageExtensions: includeDevPages
    ? ["tsx", "ts", "jsx", "js", "dev.tsx", "dev.ts"]
    : ["tsx", "ts", "jsx", "js"],
  // Метаданные в начальном <head>, а не потоком в body (динамическая главная).
  htmlLimitedBots: /.*/,
  ...(basePath ? { basePath } : {}),
  distDir,
  poweredByHeader: false,
  // pdfkit reads Helvetica.afm beside its own module. Webpack does not emit that
  // file (.next/server/chunks/data/Helvetica.afm), so the server must require
  // the package from node_modules.
  serverExternalPackages: ["pdfkit"],
  trailingSlash: true,
  // NextAuth callbacks and API POSTs break when Next.js 308-redirects them to a trailing slash.
  skipTrailingSlashRedirect: true,
  productionBrowserSourceMaps: false,
  experimental: {
    // Lower peak memory during `next build` (slightly slower compile).
    webpackMemoryOptimizations: true,
    cpus: Number.isFinite(buildCpus) && buildCpus > 0 ? buildCpus : 1,
  },
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
    NEXT_PUBLIC_APP_VERSION: appVersion,
    NEXT_PUBLIC_APP_COMMIT: appCommit,
  },
  async headers() {
    return [
      {
        source: "/downloads/apk.json",
        headers: [{ key: "Cache-Control", value: "no-cache, must-revalidate" }],
      },
      {
        source: "/mascot/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
} satisfies NextConfig;

const sentryEnabled = Boolean(
  process.env.SENTRY_DSN?.trim() || process.env.NEXT_PUBLIC_SENTRY_DSN?.trim(),
);

export default sentryEnabled
  ? withSentryConfig(nextConfig, {
      silent: true,
      sourcemaps: {
        disable: !process.env.SENTRY_AUTH_TOKEN?.trim(),
      },
      widenClientFileUpload: false,
      disableLogger: true,
      automaticVercelMonitors: false,
    })
  : nextConfig;
