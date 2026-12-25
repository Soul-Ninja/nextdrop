import { z } from "zod";
import { request, retry } from "./http";
import type { ReleaseInfo, ReleaseKind } from "../public/release";

// TMDB catalog reads for detail pages. Every response is untrusted: it is validated here, arrays are capped,
// image paths must be plain TMDB file names, and anything malformed is dropped rather than shown.
const text = (max: number) => z.string().trim().max(max);
const img = z.string().regex(/^\/[\w-]+\.(jpg|jpeg|png|svg|webp)$/).nullable().catch(null);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => !v.startsWith("0000")).nullable().catch(null);
const named = z.object({id: z.int(), name: text(200)});
const list = <T extends z.ZodType>(item: T, max: number, keep: (row: z.output<T>) => boolean = () => true) => z.array(z.unknown()).max(5000).default([])
  .transform(rows => rows.flatMap(row => { const r = item.safeParse(row); return r.success && keep(r.data as z.output<T>) ? [r.data as z.output<T>] : []; }).slice(0, max));
// The crew jobs this site shows. TMDB lists crew in no set order and big films have 500+ entries, so the list is
// narrowed to these before it is cut; otherwise the director can fall past the cut.
const crewOrder = ["Director", "Screenplay", "Writer", "Story", "Novel", "Characters", "Producer", "Original Music Composer", "Director of Photography", "Editor"];

const video = z.object({site: z.string(), type: z.string(), official: z.boolean().optional(), key: z.string(), name: text(300).default("")});
const provider = z.object({provider_id: z.int(), provider_name: text(120), logo_path: img, display_priority: z.int().optional()});
const providers = z.object({results: z.record(z.string(), z.object({
  link: z.string().url().optional(),
  flatrate: list(provider, 30), free: list(provider, 30), ads: list(provider, 30), rent: list(provider, 30), buy: list(provider, 30),
}).loose())}).default({results: {}});
// gender: TMDB's code (1 female, 2 male, 3 non-binary, 0 not set); used only to name a lead in a recommendation reason.
const castMember = z.object({id: z.int(), name: text(200), character: text(300).default(""), profile_path: img, order: z.int().default(999), gender: z.int().default(0)});
const crewMember = z.object({id: z.int(), name: text(200), job: text(120), department: text(120), profile_path: img});
const card = z.object({
  id: z.int(), title: text(300).optional(), name: text(300).optional(), poster_path: img, media_type: z.string().optional(),
  release_date: day.optional(), first_air_date: day.optional(), vote_average: z.number().optional(), adult: z.boolean().optional(),
});

const movieSchema = z.object({
  id: z.int(), title: text(300).min(1), original_title: text(300).default(""), original_language: text(12).default(""),
  overview: text(4000).default(""), tagline: text(400).default(""), runtime: z.int().nullable().catch(null), status: text(60).default(""),
  release_date: day, vote_average: z.number().default(0), vote_count: z.int().default(0), adult: z.boolean().optional(),
  poster_path: img, backdrop_path: img, genres: list(named, 8),
  production_companies: list(z.object({id: z.int(), name: text(200), logo_path: img, origin_country: text(4).default("")}), 8),
  production_countries: list(z.object({iso_3166_1: z.string(), name: text(100)}), 8),
  spoken_languages: list(z.object({english_name: text(80)}), 8),
  belongs_to_collection: z.object({id: z.int(), name: text(200)}).nullable().catch(null),
  release_dates: z.object({results: list(z.object({iso_3166_1: z.string().regex(/^[A-Z]{2}$/),
    release_dates: list(z.object({type: z.int().min(1).max(6), release_date: z.string(), note: text(200).default("")}), 20)}), 300)}).default({results: []}),
  videos: z.object({results: list(video, 60)}).default({results: []}),
  credits: z.object({cast: list(castMember, 60), crew: list(crewMember, 200, c => crewOrder.includes(c.job))}).default({cast: [], crew: []}),
  "watch/providers": providers,
  recommendations: z.object({results: list(card, 20)}).default({results: []}),
  similar: z.object({results: list(card, 20)}).default({results: []}),
  keywords: z.object({keywords: list(named, 40)}).default({keywords: []}),
});

const season = z.object({season_number: z.int(), name: text(200), air_date: day, episode_count: z.int().default(0), poster_path: img, overview: text(2000).default("")});
const episode = z.object({air_date: day, season_number: z.int(), episode_number: z.int(), name: text(300).default("")});
const tvSchema = z.object({
  id: z.int(), name: text(300).min(1), original_name: text(300).default(""), original_language: text(12).default(""),
  overview: text(4000).default(""), tagline: text(400).default(""), status: text(60).default(""), in_production: z.boolean().default(false),
  first_air_date: day, last_air_date: day, next_episode_to_air: episode.nullable().catch(null), last_episode_to_air: episode.nullable().catch(null),
  number_of_seasons: z.int().default(0), number_of_episodes: z.int().default(0), episode_run_time: z.array(z.int()).default([]),
  vote_average: z.number().default(0), vote_count: z.int().default(0), adult: z.boolean().optional(),
  poster_path: img, backdrop_path: img, genres: list(named, 8), seasons: list(season, 60),
  networks: list(z.object({id: z.int(), name: text(120), logo_path: img}), 8),
  created_by: list(z.object({id: z.int(), name: text(200), profile_path: img}), 8),
  production_companies: list(z.object({id: z.int(), name: text(200), logo_path: img, origin_country: text(4).default("")}), 8),
  origin_country: z.array(z.string()).default([]), spoken_languages: list(z.object({english_name: text(80)}), 8),
  videos: z.object({results: list(video, 60)}).default({results: []}),
  aggregate_credits: z.object({
    cast: list(z.object({id: z.int(), name: text(200), profile_path: img, total_episode_count: z.int().default(0), order: z.int().default(999), gender: z.int().default(0),
      roles: list(z.object({character: text(300), episode_count: z.int().default(0)}), 6)}), 60),
    crew: list(z.object({id: z.int(), name: text(200), profile_path: img, department: text(120),
      jobs: list(z.object({job: text(120), episode_count: z.int().default(0)}), 6)}), 200, c => c.jobs.some(j => crewOrder.includes(j.job) || j.job === "Executive Producer" || j.job === "Showrunner")),
  }).default({cast: [], crew: []}),
  "watch/providers": providers,
  recommendations: z.object({results: list(card, 20)}).default({results: []}),
  keywords: z.object({results: list(named, 40)}).default({results: []}),
});

const personSchema = z.object({
  id: z.int(), name: text(200).min(1), biography: text(8000).default(""), birthday: day.optional(), deathday: day.optional(),
  place_of_birth: text(200).nullable().catch(null), profile_path: img, known_for_department: text(80).default(""), adult: z.boolean().optional(),
  combined_credits: z.object({
    cast: list(card.extend({character: text(300).default(""), popularity: z.number().default(0), vote_count: z.int().default(0)}), 400),
    crew: list(card.extend({job: text(120), popularity: z.number().default(0), vote_count: z.int().default(0)}), 400),
  }).default({cast: [], crew: []}),
});

export type Movie = z.infer<typeof movieSchema>;
export type Series = z.infer<typeof tvSchema>;
export type Person = z.infer<typeof personSchema>;
export type Card = z.infer<typeof card>;
export type Video = z.infer<typeof video>;

async function get(token: string, path: string, params: Record<string, string>, read = request) {
  if (!token) throw new Error("TMDB token missing");
  const url = new URL("https://api.themoviedb.org/3" + path);
  url.search = new URLSearchParams({language: "en-US", ...params}).toString();
  // An unknown ID is "no such title" (null), not an outage.
  const reply = await retry(async () => { const r = await read(url, {Authorization: "Bearer " + token}); return r.status === 404 ? {status: 200, body: "null"} : r; });
  return JSON.parse(reply.body) as unknown;
}

const parse = <T extends z.ZodType>(schema: T, raw: unknown) => {
  if (raw === null) return null;
  const result = schema.safeParse(raw);
  if (!result.success || (result.data as {adult?: boolean}).adult) return null;
  return result.data as z.output<T>;
};

export const movieDetails = async (token: string, id: number, read = request) =>
  parse(movieSchema, await get(token, "/movie/" + id, {append_to_response: "release_dates,videos,credits,watch/providers,recommendations,similar,keywords"}, read));
export const seriesDetails = async (token: string, id: number, read = request) =>
  parse(tvSchema, await get(token, "/tv/" + id, {append_to_response: "aggregate_credits,videos,watch/providers,recommendations,keywords"}, read));
export const personDetails = async (token: string, id: number, read = request) =>
  parse(personSchema, await get(token, "/person/" + id, {append_to_response: "combined_credits"}, read));

// ---- Mapping TMDB into the shared release model -------------------------------------------------------------

const kinds: Record<number, ReleaseKind> = {1: "premiere", 2: "limited", 3: "theatrical", 4: "digital", 5: "physical", 6: "tv"};

// TMDB lists calendar dates; its midnight-UTC times are not announced times, so precision stays "day".
export function movieReleases(movie: Pick<Movie, "id" | "release_dates">, checkedAt: string): ReleaseInfo[] {
  const source = {name: "TMDB", url: `https://www.themoviedb.org/movie/${movie.id}/releases`};
  return movie.release_dates.results.flatMap(country => country.release_dates.flatMap(item => {
    const date = item.release_date.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith("0000")) return [];
    return [{kind: kinds[item.type], region: country.iso_3166_1, date, at: null, precision: "day" as const, confidence: "listed" as const,
      provider: null, label: item.note || null, source, checkedAt}];
  }));
}

export function seriesReleases(series: Series, checkedAt: string): ReleaseInfo[] {
  const source = {name: "TMDB", url: `https://www.themoviedb.org/tv/${series.id}`};
  const out: ReleaseInfo[] = [];
  const base = {region: null, at: null, precision: "day" as const, confidence: "listed" as const, provider: null, source, checkedAt};
  if (series.first_air_date) out.push({...base, kind: "tv", date: series.first_air_date, label: "Series premiere"});
  for (const season of series.seasons) if (season.season_number > 1 && season.air_date)
    out.push({...base, kind: "tv", date: season.air_date, label: `${season.name || "Season " + season.season_number} premiere`});
  const next = series.next_episode_to_air;
  if (next?.air_date) out.push({...base, kind: "air", date: next.air_date, label: `S${next.season_number} E${next.episode_number}`});
  return out;
}

export const trailer = (videos: Video[]) =>
  videos.find(v => v.site === "YouTube" && v.type === "Trailer" && v.official === true && /^[\w-]{11}$/.test(v.key))
  ?? videos.find(v => v.site === "YouTube" && v.type === "Trailer" && /^[\w-]{11}$/.test(v.key)) ?? null;

export const youtube = (videos: Video[]) => videos.filter(v => v.site === "YouTube" && /^[\w-]{11}$/.test(v.key) &&
  ["Trailer", "Teaser", "Clip", "Featurette", "Behind the Scenes"].includes(v.type)).slice(0, 8);

export function keyCrew(crew: {id: number; name: string; job: string; profile_path: string | null}[]) {
  const seen = new Map<number, {id: number; name: string; profile_path: string | null; jobs: string[]}>();
  for (const job of crewOrder) for (const member of crew.filter(c => c.job === job)) {
    const entry = seen.get(member.id) ?? {id: member.id, name: member.name, profile_path: member.profile_path, jobs: []};
    entry.jobs.push(job === "Original Music Composer" ? "Music" : job === "Director of Photography" ? "Cinematography" : job);
    seen.set(member.id, entry);
  }
  return [...seen.values()].slice(0, 12);
}

export type WatchOptions = {link: string | null; stream: {id: number; name: string; logo: string | null; type: string}[];
  rent: {id: number; name: string; logo: string | null}[]; buy: {id: number; name: string; logo: string | null}[]};

// Providers for one country only: availability elsewhere never implies availability here.
export function watchOptions(raw: Movie["watch/providers"], region: string): WatchOptions {
  const entry = raw.results[region];
  const map = (rows: z.infer<typeof provider>[], type = "") => rows.map(p => ({id: p.provider_id, name: p.provider_name, logo: p.logo_path, type}));
  if (!entry) return {link: null, stream: [], rent: [], buy: []};
  const stream = [...map(entry.flatrate, "Subscription"), ...map(entry.free, "Free"), ...map(entry.ads, "With ads")]
    .filter((p, i, all) => all.findIndex(q => q.id === p.id) === i);
  return {link: entry.link?.startsWith("https://www.themoviedb.org/") ? entry.link : null, stream, rent: map(entry.rent), buy: map(entry.buy)};
}

// ---- Feeds for discovery surfaces -------------------------------------------------------------------------

const feedCard = card.extend({backdrop_path: img.optional(), overview: text(4000).default(""), popularity: z.number().default(0), vote_count: z.int().default(0),
  genre_ids: z.array(z.int()).max(20).catch([]).default([])});
export type FeedCard = z.infer<typeof feedCard>;
const personHit = z.object({id: z.int(), name: text(200).min(1), profile_path: img, known_for_department: text(80).default(""),
  adult: z.boolean().optional(), popularity: z.number().default(0), media_type: z.literal("person").default("person"),
  known_for: list(card, 3)});
export type PersonHit = z.infer<typeof personHit>;
const feedPage = z.object({results: z.array(z.unknown()).max(100).default([]), total_pages: z.int().default(1), total_results: z.int().default(0)});

// One page of a TMDB list. People are kept only where the caller asks for them (search); titles must be named.
export async function pagedFeed(token: string, path: string, params: Record<string, string>, read = request) {
  const page = feedPage.safeParse(await get(token, path, params, read));
  if (!page.success) return {items: [] as (FeedCard | PersonHit)[], pages: 0, total: 0};
  // /search/person rows carry no media_type; every other list marks people explicitly.
  const people = path === "/search/person";
  const items = page.data.results.flatMap((row): (FeedCard | PersonHit)[] => {
    if (people || (row as {media_type?: unknown})?.media_type === "person") {
      const hit = personHit.safeParse(row);
      return hit.success && !hit.data.adult ? [hit.data] : [];
    }
    const title = feedCard.safeParse(row);
    return title.success && !title.data.adult && (title.data.title || title.data.name) ? [title.data] : [];
  }).slice(0, 20);
  // TMDB serves at most 500 pages of any list.
  return {items, pages: Math.min(page.data.total_pages, 500), total: page.data.total_results};
}

export async function feed(token: string, path: string, params: Record<string, string>, read = request) {
  return (await pagedFeed(token, path, params, read)).items.filter((item): item is FeedCard => item.media_type !== "person");
}

export const isPerson = (item: FeedCard | PersonHit): item is PersonHit => item.media_type === "person";

const genreList = z.object({genres: list(named, 40)});
export async function genres(token: string, kind: "movie" | "tv", read = request) {
  const parsed = genreList.safeParse(await get(token, `/genre/${kind}/list`, {}, read));
  return parsed.success ? parsed.data.genres : [];
}

// A light per-film read for cards: its dates and where it streams, in one request.
const briefSchema = z.object({
  id: z.int(), title: text(300).min(1), poster_path: img, backdrop_path: img, overview: text(4000).default(""), adult: z.boolean().optional(),
  vote_average: z.number().default(0), vote_count: z.int().default(0), genres: list(named, 8), release_date: day.optional(),
  release_dates: movieSchema.shape.release_dates, "watch/providers": providers,
});
export type Brief = z.infer<typeof briefSchema>;
export const movieBrief = async (token: string, id: number, read = request) =>
  parse(briefSchema, await get(token, "/movie/" + id, {append_to_response: "release_dates,watch/providers"}, read));

// The same light read for a series card.
const tvBriefSchema = z.object({id: z.int(), name: text(300).min(1), poster_path: img, backdrop_path: img, overview: text(4000).default(""),
  adult: z.boolean().optional(), vote_average: z.number().default(0), vote_count: z.int().default(0), genres: list(named, 8)});
export const seriesBrief = async (token: string, id: number, read = request) =>
  parse(tvBriefSchema, await get(token, "/tv/" + id, {}, read));

const providerListSchema = z.object({results: list(z.object({provider_id: z.int(), provider_name: text(120), logo_path: img,
  display_priorities: z.record(z.string(), z.int()).default({})}), 400)});
// Stores and catalogue aggregators sell or index titles rather than stream a subscription catalogue.
// shortcut: a fixed exclusion list by TMDB provider ID; revisit if TMDB adds a monetization flag to this endpoint.
const NOT_STREAMERS = new Set([2, 3, 10, 7, 68, 192, 2791, 175, 1796, 1899, 1968]);
export async function streamingServices(token: string, region: string, read = request) {
  const [movies, tv] = await Promise.all(["movie", "tv"].map(async kind =>
    providerListSchema.safeParse(await get(token, `/watch/providers/${kind}`, {watch_region: region}, read))));
  const seen = new Map<number, {id: number; name: string; logo: string | null; priority: number}>();
  for (const page of [movies, tv]) if (page.success) for (const p of page.data.results) {
    const priority = p.display_priorities[region];
    if (priority === undefined || NOT_STREAMERS.has(p.provider_id) || /store|kids|amazon video|play movies|channel$/i.test(p.provider_name)) continue;
    const prior = seen.get(p.provider_id);
    if (!prior || priority < prior.priority) seen.set(p.provider_id, {id: p.provider_id, name: p.provider_name, logo: p.logo_path, priority});
  }
  return [...seen.values()].sort((a, b) => a.priority - b.priority);
}
