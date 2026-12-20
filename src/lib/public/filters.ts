import { z } from "zod";

// Search and browse filters from a page's query string. Pure, so the TMDB request it produces is tested
// without the network. Anything malformed falls back to "no filter" rather than an error page.
export type Filters = {
  q: string; type: "all" | "movie" | "tv" | "person"; genre: number | null; year: number | null; provider: number | null;
  release: "any" | "theatrical" | "digital"; status: "any" | "upcoming" | "released"; page: number;
};
type Raw = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;
const id = z.string().regex(/^[1-9]\d{0,6}$/).transform(Number);
const pick = <T extends string>(options: readonly T[], value: string | undefined, fallback: T) =>
  options.includes(value as T) ? value as T : fallback;

export function parseFilters(raw: Raw, thisYear: number): Filters {
  const year = z.string().regex(/^\d{4}$/).transform(Number).refine(y => y >= 1900 && y <= thisYear + 10).safeParse(first(raw.year));
  const page = z.string().regex(/^\d{1,3}$/).transform(Number).refine(p => p >= 1 && p <= 500).safeParse(first(raw.page));
  return {
    q: (first(raw.q) ?? "").trim().replace(/\s+/g, " ").slice(0, 100),
    type: pick(["all", "movie", "tv", "person"] as const, first(raw.type), "all"),
    genre: id.safeParse(first(raw.genre)).data ?? null,
    year: year.success ? year.data : null,
    provider: id.safeParse(first(raw.provider)).data ?? null,
    release: pick(["any", "theatrical", "digital"] as const, first(raw.release), "any"),
    status: pick(["any", "upcoming", "released"] as const, first(raw.status), "any"),
    page: page.success ? page.data : 1,
  };
}

export const browsing = (f: Filters) => !f.q && (f.type !== "all" || f.genre !== null || f.year !== null || f.provider !== null ||
  f.release !== "any" || f.status !== "any");

const tomorrow = (today: string) => new Date(Date.parse(today) + 86_400_000).toISOString().slice(0, 10);

// Which catalogues a browse can draw from. Release types are film-only on TMDB; genre IDs differ between
// films and series, so a genre that only one list has keeps that list alone. People are search-only.
export function browseKinds(f: Filters, movieGenres: number[], tvGenres: number[]): ("movie" | "tv")[] {
  if (f.type === "person") return [];
  return (f.type === "all" ? ["movie", "tv"] as const : [f.type]).filter(kind =>
    !(kind === "tv" && f.release !== "any") &&
    // Without the genre lists (TMDB down) a genre cannot rule a catalogue out.
    !(f.genre !== null && movieGenres.length + tvGenres.length > 0 && !(kind === "movie" ? movieGenres : tvGenres).includes(f.genre)));
}

// The TMDB discover query for one catalogue.
export function discoverParams(f: Filters, region: string, today: string, kind: "movie" | "tv"): Record<string, string> {
  const out: Record<string, string> = {include_adult: "false", sort_by: "popularity.desc", page: String(f.page)};
  // A regional release type dates the film by that country's release; otherwise by its first release anywhere.
  const field = kind === "tv" ? "first_air_date" : f.release === "any" ? "primary_release_date" : "release_date";
  if (kind === "movie" && f.release !== "any") { out.region = region; out.with_release_type = f.release === "theatrical" ? "2|3" : "4"; }
  let from = f.year ? `${f.year}-01-01` : "", to = f.year ? `${f.year}-12-31` : "";
  if (f.status === "upcoming") from = [from, tomorrow(today)].sort().at(-1)!;
  if (f.status === "released") to = to && to < today ? to : today;
  if (from) out[field + ".gte"] = from;
  if (to) out[field + ".lte"] = to;
  if (f.genre) out.with_genres = String(f.genre);
  if (f.provider) { out.watch_region = region; out.with_watch_providers = String(f.provider); out.with_watch_monetization_types = "flatrate|free|ads"; }
  return out;
}

// The TMDB search request for a typed query. Years are native to film and series search only.
export function searchRequest(f: Filters): {path: string; params: Record<string, string>} {
  const params: Record<string, string> = {query: f.q, include_adult: "false", page: String(f.page)};
  if (f.type === "movie" && f.year) params.primary_release_year = String(f.year);
  if (f.type === "tv" && f.year) params.first_air_date_year = String(f.year);
  return {path: f.type === "all" ? "/search/multi" : "/search/" + f.type, params};
}

// Search endpoints cannot filter by genre or date, so those filters narrow each page of results here.
// Platform and release type cannot be applied to a search at all; the page says so.
type Hit = {media_type?: string; genre_ids?: number[]; release_date?: string | null; first_air_date?: string | null};
export function narrow<T extends Hit>(items: T[], f: Filters, today: string) {
  const titleFilters = f.genre !== null || f.year !== null || f.status !== "any";
  return items.filter(item => {
    if (item.media_type === "person") return !titleFilters && (f.type === "all" || f.type === "person");
    const date = item.release_date ?? item.first_air_date ?? null;
    if (f.genre !== null && !(item.genre_ids ?? []).includes(f.genre)) return false;
    if (f.year !== null && date?.slice(0, 4) !== String(f.year)) return false;
    if (f.status === "upcoming" && !(date && date > today)) return false;
    if (f.status === "released" && !(date && date <= today)) return false;
    return true;
  });
}

export const ignoredInSearch = (f: Filters) => [f.provider !== null && "platform", f.release !== "any" && "release type"].filter(Boolean) as string[];
