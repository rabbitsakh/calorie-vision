import Link from "next/link";
import { ApkDownloadLink } from "@/components/ApkDownloadLink";
import { InstallPageClient } from "@/components/InstallPageClient";
import {
  getApkDownloadUrl,
  getApkManifestUrl,
  getRustoreBadgeUrl,
  getRustoreUrl,
  RUSTORE_BADGE_SRC,
} from "@/lib/android-install";
import { readHostedApkReleaseLabel } from "@/lib/read-apk-manifest";
import { withBasePath } from "@/lib/paths";
import { MetrikaLink } from "@/components/MetrikaLink";
import { pageMetadata } from "@/lib/seo";
import { METRIKA_GOALS } from "@/lib/yandex-metrika";

export const metadata = pageMetadata("install");

export default function InstallPage() {
  const apkUrl = getApkDownloadUrl();
  const manifestUrl = getApkManifestUrl(apkUrl);
  const apkLabel = readHostedApkReleaseLabel(apkUrl);
  const rustoreUrl = getRustoreUrl();
  const rustoreBadgeUrl = getRustoreBadgeUrl();

  return (
    <main className="lb-install mx-auto flex min-h-[100dvh] w-full max-w-xl flex-col gap-6 px-4 py-8">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wide text-[var(--accent)]">На телефон</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-[var(--foreground)]">Установка</h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--muted-strong)]">
          Calorie Vision — PWA. Добавьте на главный экран: иконка, полноэкранный режим, удобный дневник.
          На Android удобнее ставить из RuStore. Напоминания на iPhone работают только с этой иконки
          (iOS 16.4+).
        </p>
      </div>

      <InstallPageClient />

      {rustoreUrl && rustoreBadgeUrl ? (
        <section className="rounded-2xl border border-[var(--border-quiet)] bg-[var(--surface-mist)]/70 p-4">
          <h2 className="font-semibold text-[var(--foreground)]">Android · RuStore</h2>
          <p className="mt-1 text-sm text-[var(--muted-strong)]">
            Бесплатное приложение в официальном магазине — тот же дневник и зал. Обновления приходят
            сами, без Google Play.
          </p>
          <MetrikaLink
            href={rustoreBadgeUrl}
            goal={METRIKA_GOALS.landingCtaInstall}
            external
            className="landing-rustore-badge mt-3"
            ariaLabel="Скачать из RuStore"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={withBasePath(RUSTORE_BADGE_SRC)}
              alt="Скачать из RuStore"
              width={188}
              height={68}
              decoding="async"
            />
          </MetrikaLink>
        </section>
      ) : null}

      <section className="rounded-2xl border border-[var(--border-quiet)] bg-[var(--accent-soft)]/50 p-4">
        <h2 className="font-semibold text-[var(--foreground)]">Android · APK</h2>
        <p className="mt-1 text-sm text-[var(--muted-strong)]">
          Тот же дневник на телефоне: офлайн-иконка, напоминания и камера. Установите APK
          напрямую — без Google Play.
        </p>
        <div className="mt-3">
          <ApkDownloadLink
            apkUrl={apkUrl}
            manifestUrl={manifestUrl}
            initialLabel={apkLabel}
            className="btn btn-primary"
          >
            Скачать APK
          </ApkDownloadLink>
        </div>
        <p className="mt-2 text-[length:var(--type-caption-size)] leading-relaxed text-[var(--muted)]">
          Файл: <code className="text-[var(--muted)]">calorie-vision.apk</code>. Номер и дата берутся из
          манифеста рядом с ним и обновляются вместе с файлом.
        </p>
      </section>

      <div className="flex flex-wrap gap-2">
        <Link href={withBasePath("/ration")} className="btn btn-primary">
          Открыть рацион
        </Link>
        <Link href={withBasePath("/")} className="btn btn-secondary">
          На главную
        </Link>
      </div>
    </main>
  );
}
