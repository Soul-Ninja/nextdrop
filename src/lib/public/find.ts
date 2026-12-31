// Find: films and series by mood, language, era, length and the platforms a visitor has. Pure, so the
// mapping onto TMDB's discover filters is tested without the network. A mood is a set of TMDB genres
// (films and series use different genre lists), never a claim about a title beyond its genres.

type Raw = Record<string, string | string[] | undefined>;
export type Kind = "movie" | "tv";
type GenreRule = {with: string; without?: string};
export type Mood = {id: string; label: string; movie?: GenreRule; tv?: GenreRule};

// "|" is any of these genres, "," is all of them (TMDB's syntax).
export const MOODS: Mood[] = [
  {id: "feelgood", label: "Feel-good", movie: {with: "35|10751|10749|16", without: "27,53,80,10752"}, tv: {with: "35|10751|16", without: "80,10768"}},
  {id: "thrill", label: "Edge of your seat", movie: {with: "53|28", without: "16,10751"}, tv: {with: "80|9648|10759", without: "16,10762"}},
  {id: "mind", label: "Mind-bending", movie: {with: "878|9648"}, tv: {with: "10765|9648"}},
  {id: "laugh", label: "Laugh out loud", movie: {with: "35", without: "18,27"}, tv: {with: "35", without: "18"}},
  {id: "cry", label: "A good cry", movie: {with: "18,10749"}, tv: {with: "18", without: "80,10759,10765,35"}},
  {id: "scary", label: "Scary", movie: {with: "27"}},
  {id: "family", label: "Family night", movie: {with: "10751|16", without: "27,53,80"}, tv: {with: "10751|16|10762"}},
  {id: "epic", label: "Epic adventure", movie: {with: "12|14"}, tv: {with: "10759|10765"}},
  {id: "dark", label: "Dark & gritty", movie: {with: "80", without: "35,16,10751"}, tv: {with: "80", without: "35,16"}},
  {id: "love", label: "Romance", movie: {with: "10749"}},
  {id: "real", label: "Real stories", movie: {with: "99|36"}, tv: {with: "99"}},
];

// Original language (ISO 639-1). Indian languages first: the pilot is India.
export const LANGUAGES: [string, string][] = [["hi", "Hindi"], ["ta", "Tamil"], ["te", "Telugu"], ["ml", "Malayalam"], ["kn", "Kannada"],
  ["bn", "Bengali"], ["mr", "Marathi"], ["pa", "Punjabi"], ["en", "English"], ["ko", "Korean"], ["ja", "Japanese"], ["es", "Spanish"],
  ["fr", "French"], ["zh", "Chinese"], ["tr", "Turkish"]];

export const ERAS: [string, string][] = [["new", "Last two years"], ["2010s", "2010s"], ["2000s", "2000s"], ["90s", "1990s"], ["classic", "Before 1990"]];
export const LENGTHS: Record<Kind, [string, string][]> = {
  movie: [["short", "Under 100 min"], ["mid", "100–140 min"], ["long", "Over 140 min"]],
  tv: [["short", "Half-hour episodes"], ["long", "Hour-long episodes"]],
};
export const SORTS: [string, string][] = [["popular", "Popular"], ["best", "Top rated"], ["new", "Newest"]];

export type Find = {type: Kind; mood: string | null; lang: string | null; era: string | null; length: string | null;
  sort: "popular" | "best" | "new"; providers: number[]; page: number};

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
const pick = <T extends string>(value: string, allowed: readonly T[]) => (allowed as readonly string[]).includes(value) ? value as T : null;

// Query strings are untrusted: anything outside the known values is dropped, not passed on to TMDB.
export function parseFind(raw: Raw): Find {
  const type = one(raw.type) === "tv" ? "tv" : "movie";
  const mood = MOODS.find(m => m.id === one(raw.mood) && m[type])?.id ?? null;
  const providers = (Array.isArray(raw.p) ? raw.p : raw.p ? [raw.p] : []).map(Number)
    .filter(n => Number.isInteger(n) && n > 0 && n < 1e6).slice(0, 12);
  const page = Math.min(500, Math.max(1, Number.parseInt(one(raw.page), 10) || 1));
  return {type, mood, lang: pick(one(raw.lang), LANGUAGES.map(l => l[0])), era: pick(one(raw.era), ERAS.map(e => e[0])),
    length: pick(one(raw.length), LENGTHS[type].map(l => l[0])), sort: pick(one(raw.sort), ["popular", "best", "new"] as const) ?? "popular",
    providers: [...new Set(providers)], page};
}

export const choosing = (f: Find) => !!(f.mood || f.lang || f.era || f.length || f.providers.length || f.sort !== "popular" || f.type !== "movie");

function shiftYears(day: string, years: number) {
  return `${Number(day.slice(0, 4)) + years}${day.slice(4)}`;
}

// TMDB discover parameters. Only released titles: Find is for something to watch now; the radar covers what is coming.
export function findParams(f: Find, region: string, today: string): Record<string, string> {
  const movie = f.type === "movie";
  const date = movie ? "primary_release_date" : "first_air_date";
  const params: Record<string, string> = {include_adult: "false", page: String(f.page), [`${date}.lte`]: today};
  const rule = MOODS.find(m => m.id === f.mood)?.[f.type];
  if (rule) { params.with_genres = rule.with; if (rule.without) params.without_genres = rule.without; }
  if (f.lang) params.with_original_language = f.lang;
  const range: Record<string, [string | null, string | null]> = {new: [shiftYears(today, -2), null], "2010s": ["2010-01-01", "2019-12-31"],
    "2000s": ["2000-01-01", "2009-12-31"], "90s": ["1990-01-01", "1999-12-31"], classic: [null, "1989-12-31"]};
  const [from, to] = f.era ? range[f.era] : [null, null];
  if (from) params[`${date}.gte`] = from;
  if (to && to < today) params[`${date}.lte`] = to;
  const runtime: Record<string, [number | null, number | null]> = movie
    ? {short: [null, 100], mid: [100, 140], long: [140, null]} : {short: [null, 35], long: [40, null]};
  const [least, most] = f.length ? runtime[f.length] : [null, null];
  if (least) params["with_runtime.gte"] = String(least);
  if (most) params["with_runtime.lte"] = String(most);
  if (f.providers.length) {
    params.with_watch_providers = f.providers.join("|");
    params.watch_region = region;
    // Subscription, free and with-ads only: a title one can rent is not "on" a platform one has.
    params.with_watch_monetization_types = "flatrate|free|ads";
  }
  // Fewer people vote on regional and older titles; a lower floor keeps them findable without letting noise in.
  const smaller = (f.lang && f.lang !== "en") || f.era === "classic";
  if (f.sort === "best") {
    params.sort_by = "vote_average.desc";
    params["vote_count.gte"] = String(movie ? (smaller ? 60 : 400) : (smaller ? 30 : 200));
  } else if (f.sort === "new") {
    params.sort_by = `${date}.desc`;
    params["vote_count.gte"] = "5";
  } else {
    params.sort_by = "popularity.desc";
    params["vote_count.gte"] = String(smaller ? 10 : 50);
    params["vote_average.gte"] = "6";
  }
  return params;
}

// Ready-made starting points: each is a link to a Find query, so it is shareable and needs no extra request.
export const SHELVES: {label: string; query: Record<string, string>}[] = [
  {label: "Malayalam thrillers", query: {lang: "ml", mood: "thrill"}},
  {label: "Feel-good Hindi films", query: {lang: "hi", mood: "feelgood"}},
  {label: "Korean series", query: {type: "tv", lang: "ko"}},
  {label: "Top rated under 100 min", query: {length: "short", sort: "best"}},
  {label: "Mind-bending sci-fi", query: {mood: "mind", sort: "best"}},
  {label: "Telugu action", query: {lang: "te", mood: "thrill"}},
  {label: "Family night", query: {mood: "family"}},
  {label: "1990s Tamil hits", query: {lang: "ta", era: "90s"}},
  {label: "Scary movies", query: {mood: "scary"}},
  {label: "Comedy series", query: {type: "tv", mood: "laugh"}},
];
