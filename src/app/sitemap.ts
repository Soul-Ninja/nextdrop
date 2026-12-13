import type { MetadataRoute } from "next";
import { sitemapPages } from "@/lib/public/read";
import { moviePath, radarPath, siteOrigin } from "@/lib/public/seo";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin();
  if (!origin || !process.env.PUBLIC_DATABASE_URL) return [];
  const pages = await sitemapPages();
  return pages.map(({region,title_id})=>({
    url: origin + (title_id ? moviePath(region,title_id) : radarPath(region)),
  }));
}
