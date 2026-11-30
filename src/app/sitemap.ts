import type { MetadataRoute } from "next";
import { publicSitemap } from "@/lib/seo";

/** Маркетинговые и юридические URL. lastmod — дата текста, не сборки. */
export default function sitemap(): MetadataRoute.Sitemap {
  return publicSitemap();
}
