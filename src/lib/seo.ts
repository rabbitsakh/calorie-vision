import type { Metadata, MetadataRoute } from "next";
import { DEFAULT_RUSTORE_URL } from "@/lib/android-install";
import { GUEST_QUOTA_LINE } from "@/lib/guest-recognize";
import { absoluteSiteUrl } from "@/lib/site-url";

export const SITE_NAME = "Calorie Vision";

export const SITE_TITLE = "Calorie Vision — калории и КБЖУ по фото еды";

export const SITE_DESCRIPTION =
  "Сфотографируйте еду — Calorie Vision распознает порцию и КБЖУ, сохранит день в дневнике и поможет с залом. Веб и Android в RuStore.";

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
export const DEFAULT_OG_IMAGE = "/og.png";

const SUPPORT_EMAIL = "support@calorievision.ru";

export type SeoPageId =
  | "home"
  | "try"
  | "install"
  | "go"
  | "privacy"
  | "terms"
  | "disclaimer"
  | "welcome"
  | "login";

type SeoPage = {
  id: SeoPageId;
  /** Путь как на сайте: `trailingSlash: true`. */
  path: string;
  /** Короткий title. Для главной — уже полный, см. `absoluteTitle`. */
  title: string;
  absoluteTitle?: boolean;
  description: string;
  index: boolean;
  /** Публичные страницы, которые должны быть в sitemap. */
  inSitemap: boolean;
  ogImage: string;
  /**
   * Дата последнего смыслового изменения страницы (YYYY-MM-DD).
   * Не время сборки: sitemap не должен обновлять lastmod на каждом релизе.
   */
  lastModified?: string;
  changeFrequency?: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority?: number;
};

/**
 * Даты — последний коммит, который менял текст страницы, а не деплой.
 * Юридические: privacy и terms правились 4 ноября 2026 (экспорт),
 * дисклеймер по тексту — 26 августа 2026.
 */
export const SEO_PAGES: readonly SeoPage[] = [
  {
    id: "home",
    path: "/",
    title: SITE_TITLE,
    absoluteTitle: true,
    description: SITE_DESCRIPTION,
    index: true,
    inSitemap: true,
    ogImage: DEFAULT_OG_IMAGE,
    lastModified: "2026-12-02",
    changeFrequency: "weekly",
    priority: 1,
  },
  {
    id: "try",
    path: "/try/",
    title: "Попробовать без входа",
    description: `${GUEST_QUOTA_LINE} Порция и КБЖУ за секунды.`,
    index: true,
    inSitemap: true,
    ogImage: "/og-try.png",
    lastModified: "2026-12-02",
    changeFrequency: "monthly",
    priority: 0.9,
  },
  {
    id: "install",
    path: "/install/",
    title: "Установка",
    description:
      "Установите Calorie Vision на экран «Домой» или скачайте Android APK — без App Store и Google Play.",
    index: true,
    inSitemap: true,
    ogImage: "/og-install.png",
    lastModified: "2026-12-02",
    changeFrequency: "monthly",
    priority: 0.85,
  },
  {
    id: "go",
    path: "/go/",
    title: "Фото еды → калории и БЖУ",
    description:
      "Сфотографируйте еду — калории и БЖУ за секунды. ИИ-тренер, программы и карта мышц в том же приложении. Бесплатно.",
    index: true,
    inSitemap: true,
    ogImage: "/og-go.png",
    lastModified: "2026-12-02",
    changeFrequency: "monthly",
    priority: 0.8,
  },
  {
    id: "privacy",
    path: "/privacy/",
    title: "Политика конфиденциальности",
    description:
      "Какие данные собирает Calorie Vision (calorievision.ru), зачем обрабатывает и какие у вас права.",
    index: true,
    inSitemap: true,
    ogImage: DEFAULT_OG_IMAGE,
    lastModified: "2026-11-04",
    changeFrequency: "yearly",
    priority: 0.4,
  },
  {
    id: "terms",
    path: "/terms/",
    title: "Условия использования",
    description: "Правила пользования сервисом Calorie Vision (calorievision.ru).",
    index: true,
    inSitemap: true,
    ogImage: DEFAULT_OG_IMAGE,
    lastModified: "2026-11-04",
    changeFrequency: "yearly",
    priority: 0.4,
  },
  {
    id: "disclaimer",
    path: "/disclaimer/",
    title: "Медицинский дисклеймер",
    description:
      "Calorie Vision не является медицинской консультацией. Оценки калорий и норм носят справочный характер.",
    index: true,
    inSitemap: true,
    ogImage: DEFAULT_OG_IMAGE,
    lastModified: "2026-08-26",
    changeFrequency: "yearly",
    priority: 0.3,
  },
  {
    id: "welcome",
    path: "/welcome/",
    title: "Знакомство",
    description: "Короткое знакомство с Calorie Vision перед входом в дневник.",
    index: false,
    inSitemap: false,
    ogImage: DEFAULT_OG_IMAGE,
  },
  {
    id: "login",
    path: "/login/",
    title: "Вход",
    description: "Вход в Calorie Vision через Яндекс, Google, VK, Telegram или email.",
    index: false,
    inSitemap: false,
    ogImage: DEFAULT_OG_IMAGE,
  },
];

function pageById(id: SeoPageId): SeoPage {
  const page = SEO_PAGES.find((item) => item.id === id);
  if (!page) throw new Error(`Неизвестная SEO-страница: ${id}`);
  return page;
}

function titleField(page: SeoPage): string | { absolute: string } {
  return page.absoluteTitle ? { absolute: page.title } : page.title;
}

/** Полный заголовок для соцсетей. Absolute, чтобы шаблон `%s · Calorie Vision` не приклеился второй раз. */
function socialTitle(page: SeoPage): { absolute: string } {
  return {
    absolute: page.absoluteTitle ? page.title : `${page.title} · ${SITE_NAME}`,
  };
}

function ogImage(page: SeoPage) {
  return {
    url: page.ogImage,
    width: OG_WIDTH,
    height: OG_HEIGHT,
    alt: socialTitle(page).absolute,
  };
}

/** Метаданные одной публичной страницы: свой canonical, title и OG. */
export function pageMetadata(id: SeoPageId): Metadata {
  const page = pageById(id);
  const image = ogImage(page);
  return {
    title: titleField(page),
    description: page.description,
    alternates: { canonical: absoluteSiteUrl(page.path) },
    robots: page.index
      ? { index: true, follow: true }
      : { index: false, follow: false },
    openGraph: {
      type: "website",
      locale: "ru_RU",
      siteName: SITE_NAME,
      title: socialTitle(page),
      description: page.description,
      url: absoluteSiteUrl(page.path),
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle(page),
      description: page.description,
      images: [image.url],
    },
  };
}

/** Sitemap только индексируемых страниц, с фиксированным lastmod. */
export function publicSitemap(): MetadataRoute.Sitemap {
  return SEO_PAGES.filter((page) => page.inSitemap).map((page) => ({
    url: absoluteSiteUrl(page.path),
    lastModified: page.lastModified,
    changeFrequency: page.changeFrequency,
    priority: page.priority,
  }));
}

/**
 * Вопросы и ответы с лендинга, без разметки ссылок.
 * Текст совпадает с видимым FAQ в `LandingPage`.
 */
export const LANDING_FAQ: readonly { question: string; answer: string }[] = [
  {
    question: "Это правда бесплатно?",
    answer:
      "Да. Сейчас весь дневник — без подписки. Сообщим заранее, если появятся платные возможности; базовый учёт останется доступным.",
  },
  {
    question: "Как установить на телефон?",
    answer:
      "Один блок выше — установка: RuStore / APK на Android и Safari «На экран Домой» на iPhone.",
  },
  {
    question: "Насколько точны калории по фото?",
    answer:
      "Умная оценка, не лаборатория. Перед сохранением видны порция и уверенность — можно поправить; приложение запомнит правки.",
  },
  {
    question: "Что если нет интернета?",
    answer:
      "Фото и сохранения остаются в офлайн-очереди. Когда сеть появится — распознаем и отправим.",
  },
  {
    question: "Можно ли без фото?",
    answer: "Да — название, избранное или штрихкод. Фото просто быстрее дома и в кафе.",
  },
  {
    question: "Можно попробовать без аккаунта?",
    answer: `Да — ${GUEST_QUOTA_LINE}`,
  },
  {
    question: "Где хранятся данные?",
    answer:
      "Дневник привязан к аккаунту на сервере Calorie Vision. Подробнее — в Политике конфиденциальности.",
  },
];

/** SoftwareApplication, Organization и FAQPage для главной. */
export function landingStructuredData() {
  const home = absoluteSiteUrl("/");
  const organizationId = `${home}#organization`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": organizationId,
        name: SITE_NAME,
        url: home,
        logo: absoluteSiteUrl("/icon-512.png"),
        email: SUPPORT_EMAIL,
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${home}#app`,
        name: SITE_NAME,
        applicationCategory: "HealthApplication",
        operatingSystem: "Android",
        url: home,
        installUrl: DEFAULT_RUSTORE_URL,
        description: SITE_DESCRIPTION,
        image: absoluteSiteUrl(DEFAULT_OG_IMAGE),
        inLanguage: "ru",
        isAccessibleForFree: true,
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "RUB",
        },
        publisher: { "@id": organizationId },
      },
      {
        "@type": "FAQPage",
        "@id": `${home}#faq`,
        url: home,
        mainEntity: LANDING_FAQ.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: item.answer,
          },
        })),
      },
    ],
  };
}

/** JSON-LD для вставки в страницу. `<` экранирован. */
export function landingJsonLd(): string {
  return JSON.stringify(landingStructuredData()).replaceAll("<", "\\u003c");
}
