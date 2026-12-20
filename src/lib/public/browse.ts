import "server-only";
import { genres, isPerson, pagedFeed, type FeedCard, type PersonHit } from "../sources/catalog";
import { cached, tmdbToken } from "./cache";
import { browseKinds, discoverParams, narrow, searchRequest, type Filters } from "./filters";

// Trending, search and filtered browse for the full-list pages. Each page of results is cached per query.
const day = 24 * 3600 * 1000;
export const genreOptions = () => cached("genres", async () => {
  const [movie, tv] = await Promise.all([genres(tmdbToken(), "movie"), genres(tmdbToken(), "tv")]);
  if (!movie.length && !tv.length) throw new Error("TMDB genres unavailable");
  return {movie, tv};
}, day);

export type Results = {items: (FeedCard | PersonHit)[]; pages: number; total: number};
const tag = (items: (FeedCard | PersonHit)[], kind: "movie" | "tv") =>
  items.map(item => isPerson(item) ? item : {...item, media_type: item.media_type ?? kind});

export const trendingPage = (media: "all" | "movie" | "tv", window: "day" | "week", page: number) =>
  cached(`trending:${media}:${window}:${page}:${new Date().toISOString().slice(0, 13)}`, async (): Promise<Results> => {
    const found = await pagedFeed(tmdbToken(), `/trending/${media}/${window}`, {page: String(page)});
    const items = found.items.filter(item => !isPerson(item) && item.poster_path);
    return {items: media === "all" ? items : tag(items, media), pages: found.pages, total: found.total};
  });

export async function search(f: Filters, today: string): Promise<Results> {
  const {path, params} = searchRequest(f);
  // The cache holds TMDB's page as served; filters that TMDB search cannot apply narrow it per request.
  const found = await cached(`search:${path}:${new URLSearchParams(params)}`, () => pagedFeed(tmdbToken(), path, params));
  const items = f.type === "movie" || f.type === "tv" ? tag(found.items, f.type) : found.items;
  return {...found, items: narrow(items, f, today)};
}

// A browse over films, series or both. Both are merged by TMDB popularity, so each page holds up to 40.
export async function browse(f: Filters, region: string, today: string): Promise<Results> {
  const lists = await genreOptions().catch(() => ({movie: [], tv: []}));
  const kinds = browseKinds(f, lists.movie.map(g => g.id), lists.tv.map(g => g.id));
  // Films and series load apart: one failing leaves the other's results. Both failing is an outage.
  const settled = await Promise.allSettled(kinds.map(kind => {
    const params = discoverParams(f, region, today, kind);
    return cached(`discover:${kind}:${new URLSearchParams(params)}`, async () =>
      ({...await pagedFeed(tmdbToken(), "/discover/" + kind, params), kind}));
  }));
  if (settled.length && settled.every(result => result.status === "rejected")) throw new Error("TMDB unavailable");
  const pages = settled.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
  const items = pages.flatMap(page => tag(page.items, page.kind))
    .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
  return {items, pages: Math.max(0, ...pages.map(page => page.pages)), total: pages.reduce((sum, page) => sum + page.total, 0)};
}
