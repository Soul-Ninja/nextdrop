import type { MetadataRoute } from "next";
import { arrivals } from "@/lib/public/arrivals";
import { calendarZone } from "@/lib/public/calendar";
import { digital, recent, services, theatreList, trending } from "@/lib/public/feeds";
import { sitemapPages } from "@/lib/public/read";
import { todayIn } from "@/lib/public/release";
import { moviePath, radarPath, siteOrigin } from "@/lib/public/seo";

export const dynamic = "force-dynamic";

// Indexable pages only: India discovery pages, the platforms and titles they currently list, and
// release-database pages that meet the confirmed-only rule. A source that fails just drops its URLs.
const INDEXED = "IN";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin();
  if (!origin) return [];
  const root = radarPath(INDEXED);
  const today = todayIn(calendarZone(INDEXED));
  const [hot, cinema, stream, fresh, coming, streamers, verified] = await Promise.all([
    trending().catch(() => []), theatreList(INDEXED, today, "soon", null).catch(() => []), digital(INDEXED, today).catch(() => []),
    recent(INDEXED, today).catch(() => []), arrivals(INDEXED, today).catch(() => []), services(INDEXED).catch(() => []),
    process.env.READER_DATABASE_URL ? sitemapPages().catch(() => []) : [],
  ]);
  const paths = new Set([root, ...["trending", "theatres", "ott", "platforms"].map(page => `${root}/${page}`),
    ...streamers.map(p => `${root}/platforms/${p.id}`),
    ...hot.map(card => `${root}/${card.media_type === "tv" ? "tv" : "movie"}/${card.id}`),
    ...[...cinema, ...stream, ...fresh].map(row => `${root}/movie/${row.card.id}`),
    ...coming.map(item => `${root}/${item.type}/${item.id}`),
    ...verified.map(({region, title_id}) => title_id ? moviePath(region, title_id) : radarPath(region))]);
  return [...paths].map(path => ({url: origin + path}));
}
