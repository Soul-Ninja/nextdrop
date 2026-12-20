import "server-only";
import { feed, movieBrief, movieReleases, streamingServices, watchOptions, type Brief, type FeedCard, type WatchOptions } from "../sources/catalog";
import { cached, tmdbToken } from "./cache";
import type { ReleaseInfo } from "./release";

// Discovery feeds for the homepage and platform pages. Every list is TMDB data, cached six hours per server,
// keyed by country and day. Lists that need exact regional dates read each film once (movieBrief) so a card
// never shows a date or platform TMDB did not list for that country.

const shift = (date: string, days: number) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
const token = tmdbToken;
const briefs = (ids: number[]) => Promise.all(ids.map(id => cached("brief:" + id, () => movieBrief(token(), id)).catch(() => null)));

export type Dated = {card: FeedCard; release: ReleaseInfo; watch: WatchOptions};

function regional(brief: Brief, region: string, kinds: ReleaseInfo["kind"][], from: string, to: string) {
  const list = movieReleases(brief, new Date().toISOString())
    .filter(info => info.region === region && kinds.includes(info.kind) && info.date! >= from && info.date! <= to)
    .sort((a, b) => a.date!.localeCompare(b.date!));
  return list[0] ?? null;
}

function toCard(brief: Brief): FeedCard {
  return {id: brief.id, title: brief.title, poster_path: brief.poster_path, backdrop_path: brief.backdrop_path, overview: brief.overview,
    media_type: "movie", vote_average: brief.vote_average, vote_count: brief.vote_count, popularity: 0};
}

async function datedMovies(region: string, kinds: ReleaseInfo["kind"][], types: string, from: string, to: string, limit: number, order: "asc" | "desc") {
  const cards = await feed(token(), "/discover/movie", {region, with_release_type: types, "release_date.gte": from, "release_date.lte": to,
    sort_by: "popularity.desc", include_adult: "false"});
  const found = await briefs(cards.slice(0, limit + 4).map(card => card.id));
  const out: Dated[] = [];
  for (const brief of found) {
    if (!brief?.poster_path) continue;
    const release = regional(brief, region, kinds, from, to);
    if (release) out.push({card: toCard(brief), release, watch: watchOptions(brief["watch/providers"], region)});
  }
  return out.slice(0, limit).sort((a, b) => order === "asc" ? a.release.date!.localeCompare(b.release.date!) : b.release.date!.localeCompare(a.release.date!));
}

// Trending is worldwide on TMDB; the section says so.
export const trending = () => cached("trending:day:" + new Date().toISOString().slice(0, 10), async () =>
  (await feed(token(), "/trending/all/day", {})).filter(item => (item.media_type === "movie" || item.media_type === "tv") && item.poster_path).slice(0, 12));

export const theatres = (region: string, today: string) => cached(`theatres:${region}:${today}`, () =>
  datedMovies(region, ["theatrical", "limited"], "2|3", shift(today, 1), shift(today, 150), 12, "asc"));

// Upcoming digital dates never name a platform: TMDB lists the date, not the service.
export const digital = (region: string, today: string) => cached(`digital:${region}:${today}`, () =>
  datedMovies(region, ["digital"], "4", shift(today, 1), shift(today, 120), 10, "asc"));

export const recent = (region: string, today: string) => cached(`recent:${region}:${today}`, () =>
  datedMovies(region, ["theatrical", "limited", "digital"], "2|3|4", shift(today, -35), today, 12, "desc"));

export const services = (region: string) => cached("services:" + region, () => streamingServices(token(), region));

export const onService = (region: string, provider: number, today: string) => cached(`service:${region}:${provider}:${today}`, async () => {
  const base = {watch_region: region, with_watch_providers: String(provider), with_watch_monetization_types: "flatrate|free|ads", include_adult: "false"};
  // Each row stands alone: one failed request empties that row, not the page. All four failing is an outage.
  const settled = await Promise.allSettled([
    feed(token(), "/discover/movie", {...base, sort_by: "popularity.desc"}),
    feed(token(), "/discover/tv", {...base, sort_by: "popularity.desc"}),
    feed(token(), "/discover/movie", {...base, sort_by: "primary_release_date.desc", "primary_release_date.lte": today, "vote_count.gte": "3"}),
    feed(token(), "/discover/tv", {...base, sort_by: "first_air_date.desc", "first_air_date.lte": today, "vote_count.gte": "3"}),
  ]);
  if (settled.every(result => result.status === "rejected")) throw new Error("TMDB unavailable");
  const [popularMovies, popularSeries, newMovies, newSeries] = settled.map(result => result.status === "fulfilled" ? result.value : []);
  const tag = (rows: FeedCard[], media: "movie" | "tv") => rows.filter(r => r.poster_path).map(r => ({...r, media_type: media}));
  return {movies: tag(popularMovies, "movie"), series: tag(popularSeries, "tv"),
    recent: [...tag(newMovies, "movie"), ...tag(newSeries, "tv")]
      .sort((a, b) => (b.release_date ?? b.first_air_date ?? "").localeCompare(a.release_date ?? a.first_air_date ?? "")).slice(0, 16)};
});
