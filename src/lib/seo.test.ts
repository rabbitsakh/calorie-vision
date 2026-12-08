import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { GUEST_QUOTA_LINE } from "./guest-recognize.ts";
import {
  LANDING_FAQ,
  OG_HEIGHT,
  OG_WIDTH,
  SEO_PAGES,
  landingStructuredData,
  pageMetadata,
  publicSitemap,
} from "./seo.ts";
import { absoluteSiteUrl } from "./site-url.ts";

test("у каждой публичной страницы свой canonical", () => {
  for (const page of SEO_PAGES) {
    const metadata = pageMetadata(page.id);
    assert.equal(metadata.alternates?.canonical, absoluteSiteUrl(page.path));
    if (page.path !== "/") {
      assert.notEqual(metadata.alternates?.canonical, absoluteSiteUrl("/"));
    }
    const robots = metadata.robots;
    assert.equal(typeof robots, "object");
    assert.ok(robots && "index" in robots);
    assert.equal(robots.index, page.index);
    assert.equal(metadata.twitter?.card, "summary_large_image");
    const expectedOg = page.absoluteTitle ? page.title : `${page.title} · Calorie Vision`;
    assert.deepEqual(metadata.openGraph?.title, { absolute: expectedOg });
    assert.deepEqual(metadata.twitter?.title, { absolute: expectedOg });
  }
});

test("login и welcome закрыты и не попадают в sitemap", () => {
  const urls = publicSitemap().map((item) => item.url);
  assert.equal(urls.some((url) => url.includes("/login")), false);
  assert.equal(urls.some((url) => url.includes("/welcome")), false);
  assert.ok(urls.includes(absoluteSiteUrl("/go/")));
  for (const path of ["/", "/try/", "/install/", "/privacy/", "/terms/", "/disclaimer/"]) {
    assert.ok(urls.includes(absoluteSiteUrl(path)), path);
  }
});

test("lastmod — фиксированная дата, не время сборки", () => {
  for (const item of publicSitemap()) {
    assert.match(String(item.lastModified), /^\d{4}-\d{2}-\d{2}$/);
  }
  const sitemapSource = readFileSync(join(process.cwd(), "src/app/sitemap.ts"), "utf8");
  const seoSource = readFileSync(join(process.cwd(), "src/lib/seo.ts"), "utf8");
  assert.doesNotMatch(sitemapSource, /new Date\(/);
  assert.doesNotMatch(seoSource, /new Date\(/);
  const byUrl = new Map(publicSitemap().map((item) => [item.url, item.lastModified]));
  assert.equal(byUrl.get(absoluteSiteUrl("/privacy/")), "2026-11-04");
  assert.equal(byUrl.get(absoluteSiteUrl("/disclaimer/")), "2026-08-26");
  assert.notEqual(byUrl.get(absoluteSiteUrl("/")), byUrl.get(absoluteSiteUrl("/disclaimer/")));
});

test("на лендинге SoftwareApplication, Organization и FAQ без выдуманного рейтинга", () => {
  const data = landingStructuredData();
  assert.equal(data["@context"], "https://schema.org");
  const types = data["@graph"].map((node) => node["@type"]);
  assert.deepEqual(types, ["Organization", "SoftwareApplication", "FAQPage"]);

  const app = data["@graph"].find((node) => node["@type"] === "SoftwareApplication");
  assert.ok(app && app["@type"] === "SoftwareApplication");
  assert.equal(app.operatingSystem, "Android");
  assert.equal(app.offers.price, "0");
  assert.equal(app.offers.priceCurrency, "RUB");
  assert.equal(app.isAccessibleForFree, true);
  assert.equal("aggregateRating" in app, false);

  const faq = data["@graph"].find((node) => node["@type"] === "FAQPage");
  assert.ok(faq && faq["@type"] === "FAQPage");
  assert.equal(faq.mainEntity.length, LANDING_FAQ.length);

  const landing = readFileSync(join(process.cwd(), "src/components/LandingPage.tsx"), "utf8");
  assert.ok(landing.includes("LANDING_FAQ"));
  const visible = `${landing}\n${LANDING_FAQ.map((item) => `${item.question}\n${item.answer}`).join("\n")}`;
  for (const item of LANDING_FAQ) {
    assert.ok(visible.includes(item.question), item.question);
  }
  for (const phrase of [
    "весь дневник — без подписки",
    "«На экран Домой»",
    "не лаборатория",
    "офлайн-очереди",
    "избранное или штрихкод",
    GUEST_QUOTA_LINE,
    "Политике конфиденциальности",
  ]) {
    assert.ok(visible.includes(phrase), phrase);
  }
  assert.doesNotMatch(visible, /сахалин/i);
  assert.doesNotMatch(JSON.stringify(SEO_PAGES), /сахалин/i);
  assert.doesNotMatch(JSON.stringify(data), /aggregateRating|reviewCount|ratingValue/);
});

function ogImageUrl(id: Parameters<typeof pageMetadata>[0]): string | null {
  const images = pageMetadata(id).openGraph?.images;
  if (!Array.isArray(images)) return null;
  const first = images[0];
  if (!first || typeof first === "string" || !("url" in first)) return null;
  return String(first.url);
}

test("OG-картинки посадочных — 1200×630", () => {
  const files = ["public/og.png", "public/og-go.png", "public/og-try.png", "public/og-install.png"];
  for (const file of files) {
    const buf = readFileSync(join(process.cwd(), file));
    assert.equal(buf.subarray(12, 16).toString("ascii"), "IHDR");
    assert.equal(buf.readUInt32BE(16), OG_WIDTH);
    assert.equal(buf.readUInt32BE(20), OG_HEIGHT);
  }
  assert.equal(ogImageUrl("go"), "/og-go.png");
  assert.equal(ogImageUrl("try"), "/og-try.png");
  assert.equal(ogImageUrl("install"), "/og-install.png");
  assert.equal(ogImageUrl("home"), "/og.png");
  assert.equal(ogImageUrl("privacy"), "/og.png");
});

test("квота гостя одна и та же на лендинге, /try и /go", () => {
  assert.equal(
    GUEST_QUOTA_LINE,
    "2 фото в сутки без входа. Сохранить в дневник — после регистрации.",
  );
  for (const file of [
    "src/components/LandingPage.tsx",
    "src/components/GuestTryClient.tsx",
    "src/components/GoLanding.tsx",
    "src/lib/seo.ts",
  ]) {
    const source = readFileSync(join(process.cwd(), file), "utf8");
    assert.ok(source.includes("GUEST_QUOTA_LINE"), file);
  }
});
