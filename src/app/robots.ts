import type { MetadataRoute } from "next";
import { crawlRules, siteOrigin } from "@/lib/public/seo";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin();
  return {rules: crawlRules(), ...(origin ? {sitemap: origin + "/sitemap.xml"} : {})};
}
