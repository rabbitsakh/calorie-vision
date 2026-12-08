import Link from "next/link";
import { ApkDownloadLink } from "@/components/ApkDownloadLink";
import { BrandMark } from "@/components/BrandMark";
import { ExampleKcalCard } from "@/components/ExampleKcalCard";
import { LandingWaysObserved } from "@/components/LandingWaysObserved";
import { MetrikaLink } from "@/components/MetrikaLink";
import { displayFont } from "@/lib/app-fonts";
import {
  getApkDownloadUrl,
  getApkManifestUrl,
  getRustoreBadgeUrl,
  getRustoreUrl,
  RUSTORE_BADGE_SRC,
} from "@/lib/android-install";
import { GUEST_QUOTA_LINE } from "@/lib/guest-recognize";
import { plateSrc, plateSrcSet, PLATE_SIZES } from "@/lib/landing-plate";
import { withBasePath } from "@/lib/paths";
import { readHostedApkReleaseLabel } from "@/lib/read-apk-manifest";
import { LANDING_FAQ } from "@/lib/seo";
import { METRIKA_GOALS } from "@/lib/yandex-metrika";

const NAV = [
  { href: "#demo", label: "Как работает" },
  { href: "#ways", label: "Что распознаёт" },
  { href: "#trust", label: "Точность" },
  { href: "#install", label: "Установка" },
] as const;

const WAYS = [
  {
    title: "Тарелка",
    text: "Несколько блюд с одного кадра — каждое отдельной строкой.",
    tint: "#fde3da",
    icon: "plate",
  },
  {
    title: "Этикетка",
    text: "Таблица КБЖУ с упаковки — с пересчётом на вашу порцию.",
    tint: "#fff0d6",
    icon: "tag",
  },
  {
    title: "Упаковка",
    text: "Пачка, бутылка, стакан — объём и пересчёт на граммы.",
    tint: "#dcf1f7",
    icon: "cup",
  },
  {
    title: "Штрихкод",
    text: "Скан EAN — продукт из базы.",
    tint: "#d8f2ea",
    icon: "barcode",
  },
  {
    title: "Текст",
    text: "«Творог 5%» или «гречка с курицей».",
    tint: "#efe7ff",
    icon: "pen",
  },
] as const;

const TRUST = [
  {
    title: "Уверенность на виду",
    text: "На карточке видно, насколько ИИ уверен. Низкая — предложим варианты.",
  },
  {
    title: "Правки запоминаются",
    text: "Поправили блюдо один раз — в следующий раз подставим ваш вариант.",
  },
  {
    title: "Без сети тоже можно",
    text: "Фото подождёт в очереди и распознается, когда появится интернет.",
  },
] as const;

const DAY = [
  {
    title: "Рацион",
    text: "Остаток до нормы, белок, клетчатка и сахар относительно цели.",
    image: "/landing/scene-kitchen.webp",
  },
  {
    title: "Вода",
    text: "Стакан одним касанием. На Android — с виджета на рабочем столе.",
    image: "/landing/scene-shore.webp",
  },
  {
    title: "Зал",
    text: "Подходы, шаблоны на неделю, отдых и итог тренировки.",
    image: "/landing/scene-gym.webp",
  },
] as const;

function WayIcon({ name }: { name: (typeof WAYS)[number]["icon"] }) {
  const common = { viewBox: "0 0 24 24", fill: "none", "aria-hidden": true as const };
  if (name === "plate") {
    return (
      <svg {...common}>
        <ellipse cx="12" cy="13" rx="8" ry="5.5" stroke="#b84a2e" strokeWidth="1.8" />
        <path d="M8 12.5c1.2-2 2.4-2.2 4-1.2 1.6 1 2.6.6 4-1" stroke="#e2593a" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }
  if (name === "tag") {
    return (
      <svg {...common}>
        <path d="M4 12.5 11.2 5.3a2 2 0 0 1 1.4-.6H19v6.4a2 2 0 0 1-.6 1.4L11.5 19.4a2 2 0 0 1-2.8 0L4 14.7a1.6 1.6 0 0 1 0-2.2Z" stroke="#9a5a00" strokeWidth="1.7" />
        <circle cx="15.5" cy="8.5" r="1.1" fill="#9a5a00" />
      </svg>
    );
  }
  if (name === "cup") {
    return (
      <svg {...common}>
        <path d="M7 8h8.2v6.2a3.4 3.4 0 0 1-3.4 3.4H10A3 3 0 0 1 7 14.6V8Z" stroke="#0b7495" strokeWidth="1.7" />
        <path d="M15.2 9.2H17a2 2 0 0 1 0 4h-1.6" stroke="#0b7495" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    );
  }
  if (name === "barcode") {
    return (
      <svg {...common}>
        <path d="M5 6v12M8 6v12M10.5 6v12M14 6v12M16.5 6v12M19 6v12" stroke="#0b7a72" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M5 18.5 15.8 7.7a1.6 1.6 0 0 1 2.3 0l.2.2a1.6 1.6 0 0 1 0 2.3L7.5 21H5v-2.5Z" stroke="#5b3fa0" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M13.5 8.8 16.2 11.5" stroke="#5b3fa0" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function PlateDemo() {
  return (
    <figure className="lb-demo-wrap" id="demo">
      <div className="lb-demo">
        <picture>
          <source type="image/avif" srcSet={plateSrcSet("avif")} sizes={PLATE_SIZES} />
          <source type="image/webp" srcSet={plateSrcSet("webp")} sizes={PLATE_SIZES} />
          <img
            src={plateSrc(800, "webp")}
            alt="Фото обеда: гречка, курица и салат"
            width={1024}
            height={1024}
            sizes={PLATE_SIZES}
            fetchPriority="high"
            decoding="async"
          />
        </picture>
        <span className="lb-corner lb-c1" aria-hidden />
        <span className="lb-corner lb-c2" aria-hidden />
        <span className="lb-corner lb-c3" aria-hidden />
        <span className="lb-corner lb-c4" aria-hidden />
        <span className="lb-tag lb-t1">
          Гречка <span>150 г</span>
        </span>
        <span className="lb-tag lb-t3">
          Салат <span>120 г</span>
        </span>
        <span className="lb-tag lb-t2">
          Куриная грудка <span>120 г</span>
        </span>
      </div>
      <ExampleKcalCard />
    </figure>
  );
}

function RustoreBadge({ href, goal }: { href: string; goal: string }) {
  return (
    <MetrikaLink href={href} goal={goal} external className="landing-rustore-badge" ariaLabel="Скачать из RuStore">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={withBasePath(RUSTORE_BADGE_SRC)} alt="" width={188} height={68} decoding="async" />
    </MetrikaLink>
  );
}

export function LandingPage() {
  const rustoreUrl = getRustoreUrl();
  const rustoreBadgeUrl = getRustoreBadgeUrl();
  const apkUrl = getApkDownloadUrl();
  const manifestUrl = getApkManifestUrl(apkUrl);
  const apkLabel = readHostedApkReleaseLabel(apkUrl);

  return (
    <div className="lb">
      <header className="lb-nav">
        <Link href="/" className="lb-logo" aria-label="Calorie Vision">
          <BrandMark size={34} />
          <span>Calorie Vision</span>
        </Link>
        <nav className="lb-nav-links" aria-label="Разделы">
          {NAV.map((item) => (
            <a key={item.href} href={item.href}>
              {item.label}
            </a>
          ))}
        </nav>
        <div className="lb-nav-actions">
          <Link href="/login" className="lb-login">
            Войти
          </Link>
          <MetrikaLink href="/try" goal={METRIKA_GOALS.landingCtaTry} className="btn lb-btn lb-btn-sm">
            Попробовать
          </MetrikaLink>
        </div>
      </header>

      <section className="lb-hero">
        <div className="lb-hero-copy">
          <p className="lb-eyebrow">Без регистрации</p>
          <h1 className={`${displayFont.className} lb-title`}>
            Сфотографируйте тарелку — <span>КБЖУ готово</span>
          </h1>
          <p className="lb-lead">
            Calorie Vision разберёт блюдо на части, оценит порцию и покажет калории, белки, жиры и
            углеводы. Проверьте и сохраните в дневник.
          </p>
          <div className="lb-cta landing-cta">
            {rustoreUrl ? (
              <MetrikaLink
                href={rustoreUrl}
                goal={METRIKA_GOALS.landingCtaRustore}
                external
                className="btn lb-btn"
              >
                Скачать в RuStore
              </MetrikaLink>
            ) : null}
            <MetrikaLink href="/try" goal={METRIKA_GOALS.landingCtaTry} className="btn lb-btn lb-btn-ghost">
              Попробовать без установки
            </MetrikaLink>
          </div>
          <p className="lb-note">{GUEST_QUOTA_LINE}</p>
          <p className="lb-note">Бесплатно, без подписки · Android, iPhone и браузер</p>
        </div>
        <PlateDemo />
      </section>

      <LandingWaysObserved>
        <div className="lb-wrap">
          <p className="lb-eyebrow">Что распознаёт</p>
          <h2 className={`${displayFont.className} lb-h2`}>Пять способов записать еду</h2>
          <p className="lb-lead">Дома, в магазине и в кафе — без поиска по справочнику.</p>
          <div className="lb-ways">
            {WAYS.map((way) => (
              <article key={way.title} className="lb-card lb-way">
                <span className="lb-way-icon" style={{ background: way.tint }}>
                  <WayIcon name={way.icon} />
                </span>
                <h3>{way.title}</h3>
                <p>{way.text}</p>
              </article>
            ))}
          </div>
        </div>
      </LandingWaysObserved>

      <section id="trust" className="lb-section lb-trust">
        <div className="lb-wrap">
          <p className="lb-eyebrow">Честно о точности</p>
          <h2 className={`${displayFont.className} lb-h2`}>ИИ предлагает — решаете вы</h2>
          <p className="lb-lead">
            Калории по фото — оценка, а не лаборатория. Поэтому каждая запись проходит через проверку.
          </p>
          <div className="lb-trust-grid">
            {TRUST.map((card) => (
              <article key={card.title} className="lb-tcard">
                <h3>{card.title}</h3>
                <p>{card.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="day" className="lb-section lb-day">
        <div className="lb-wrap">
          <p className="lb-eyebrow">Весь день в одном месте</p>
          <h2 className={`${displayFont.className} lb-h2`}>Еда, вода, зал и вес</h2>
          <div className="lb-day-grid">
            {DAY.map((card) => (
              <article key={card.title} className="lb-card lb-dcard">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={withBasePath(card.image)}
                  alt=""
                  width={160}
                  height={160}
                  loading="lazy"
                  decoding="async"
                />
                <div>
                  <h3>{card.title}</h3>
                  <p>{card.text}</p>
                </div>
              </article>
            ))}
          </div>
          <div className="lb-buddy">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={withBasePath("/landing/mascot-tip.webp")}
              alt=""
              width={168}
              height={168}
              loading="lazy"
              decoding="async"
            />
            <p>
              <b>И талисман.</b> Он крепнет от дней с записями и тренировок и собирает наряды. Без строгих
              серий.
            </p>
          </div>
        </div>
      </section>

      <section id="install" className="lb-section">
        <div className="lb-wrap">
          <p className="lb-eyebrow">На телефон</p>
          <h2 className={`${displayFont.className} lb-h2`}>Поставьте за минуту</h2>
          <div className="lb-install">
            <article className="lb-card">
              <h3>Android · RuStore</h3>
              <ol>
                <li>Откройте страницу в RuStore.</li>
                <li>«Установить» — обновления придут сами.</li>
              </ol>
              {rustoreBadgeUrl ? (
                <RustoreBadge href={rustoreBadgeUrl} goal={METRIKA_GOALS.landingCtaInstall} />
              ) : rustoreUrl ? (
                <MetrikaLink
                  href={rustoreUrl}
                  goal={METRIKA_GOALS.landingCtaInstall}
                  external
                  className="btn lb-btn lb-btn-sm"
                >
                  Открыть RuStore
                </MetrikaLink>
              ) : null}
              <div className="lb-apk">
                <ApkDownloadLink
                  apkUrl={apkUrl}
                  manifestUrl={manifestUrl}
                  initialLabel={apkLabel}
                  className="lb-apk-link"
                >
                  Скачать APK напрямую
                </ApkDownloadLink>
              </div>
            </article>
            <article className="lb-card">
              <h3>iPhone · Safari</h3>
              <ol>
                <li>Откройте calorievision.ru в Safari.</li>
                <li>«Поделиться» → «На экран Домой».</li>
                <li>Запускайте с иконки — так работают напоминания.</li>
              </ol>
            </article>
            <article className="lb-card">
              <h3>Без установки</h3>
              <ol>
                <li>Откройте сайт в браузере.</li>
                <li>{GUEST_QUOTA_LINE}</li>
              </ol>
              <MetrikaLink href="/try" goal={METRIKA_GOALS.landingCtaTry} className="btn lb-btn lb-btn-sm">
                Попробовать без установки
              </MetrikaLink>
            </article>
          </div>
        </div>
      </section>

      <section id="faq" className="lb-section lb-faq">
        <div className="lb-wrap lb-faq-wrap">
          <p className="lb-eyebrow">Вопросы</p>
          <h2 className={`${displayFont.className} lb-h2`}>Частые вопросы</h2>
          {LANDING_FAQ.map((item, index) => (
            <details key={item.question} open={index === 0}>
              <summary>{item.question}</summary>
              {item.question === "Где хранятся данные?" ? (
                <p>
                  Дневник привязан к аккаунту на сервере Calorie Vision. Подробнее — в{" "}
                  <Link href="/privacy">Политике конфиденциальности</Link>.
                </p>
              ) : item.question === "Как установить на телефон?" ? (
                <p>
                  Один блок выше — <a href="#install">установка</a>: RuStore / APK на Android и Safari{" "}
                  «На экран Домой» на iPhone.
                </p>
              ) : (
                <p>{item.answer}</p>
              )}
            </details>
          ))}
        </div>
      </section>

      <footer className="lb-footer">
        <p className="lb-footer-brand">Calorie Vision</p>
        <nav className="lb-footer-links" aria-label="Правовая информация">
          <Link href="/privacy">Конфиденциальность</Link>
          <Link href="/terms">Условия</Link>
          <Link href="/disclaimer">Дисклеймер</Link>
          <Link href="/login">Войти</Link>
        </nav>
        <p>
          Дневник питания по фото ·{" "}
          <a href="mailto:support@calorievision.ru">support@calorievision.ru</a>
        </p>
      </footer>

      {rustoreUrl ? (
        <div className="lb-sticky">
          <MetrikaLink
            href={rustoreUrl}
            goal={METRIKA_GOALS.landingCtaRustore}
            external
            className="btn lb-btn"
          >
            Скачать в RuStore
          </MetrikaLink>
        </div>
      ) : (
        <div className="lb-sticky">
          <MetrikaLink href="/try" goal={METRIKA_GOALS.landingCtaTry} className="btn lb-btn">
            Попробовать без установки
          </MetrikaLink>
        </div>
      )}
    </div>
  );
}
