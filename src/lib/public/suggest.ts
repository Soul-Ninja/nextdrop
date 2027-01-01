// Search-as-you-type: ranks one page of TMDB multi-search for a short dropdown. Pure, so it is tested
// without the network. TMDB already finds the candidates (prefixes, alternative titles, translations);
// this orders them the way a person typing expects: what they typed first, then what people watch.

export type Suggestion = {kind: "movie" | "tv" | "person"; id: number; name: string; year: string | null; image: string | null; detail: string};

type Hit = {id: number; media_type?: string; title?: string; name?: string; poster_path?: string | null; profile_path?: string | null;
  release_date?: string | null; first_air_date?: string | null; popularity?: number; vote_count?: number;
  known_for_department?: string; known_for?: {title?: string; name?: string}[]};

// Accents, case and punctuation do not matter: "amelie" finds "Amélie", "spider man" finds "Spider-Man".
// Letters in any script are kept, so Hindi or Tamil titles still compare.
export const normalize = (value: string) => value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

// How well a name matches what was typed, from 1 (the whole name) down to 0.2 (TMDB matched something
// the visitor cannot see, such as an alternative title).
export function matchStrength(name: string, typed: string) {
  const n = normalize(name), t = normalize(typed);
  if (!t || !n) return 0;
  if (n === t) return 1;
  if (n.startsWith(t)) return 0.85;
  const words = n.split(" "), parts = t.split(" ");
  if (words.some(word => word.startsWith(t))) return 0.7;
  if (parts.every(part => words.some(word => word.startsWith(part)))) return 0.65;
  if (n.includes(t)) return 0.5;
  return 0.2;
}

const MAX = 8;
const MAX_PEOPLE = 3;

export function rankSuggestions(hits: Hit[], typed: string): Suggestion[] {
  const scored = hits.flatMap(hit => {
    const kind = hit.media_type === "person" ? "person" : hit.media_type === "tv" ? "tv" : hit.media_type === "movie" ? "movie" : null;
    const name = (kind === "movie" ? hit.title : hit.name) ?? hit.title ?? hit.name;
    if (!kind || !name) return [];
    const image = (kind === "person" ? hit.profile_path : hit.poster_path) ?? null;
    const year = kind === "person" ? null : (hit.release_date ?? hit.first_air_date ?? "").slice(0, 4) || null;
    // Typed text leads (x3); popularity orders equal matches on a log scale so one blockbuster does not
    // drown every exact match; a vote count rewards titles people have actually seen; no artwork sinks.
    // People carry no votes; known work stands in for them so a star is not outranked by an obscure series.
    const seen = kind === "person" ? (hit.known_for?.length ? 0.6 : 0) : 0.8 * Math.min(1, Math.log10(1 + (hit.vote_count ?? 0)) / 4);
    const score = 3 * matchStrength(name, typed) + Math.log10(1 + (hit.popularity ?? 0)) + seen - (image ? 0 : 1);
    const known = hit.known_for?.map(k => k.title ?? k.name).find(Boolean);
    const detail = kind === "person" ? [hit.known_for_department || "Person", known].filter(Boolean).join(" · ")
      : [kind === "tv" ? "Series" : "Movie", year].filter(Boolean).join(" · ");
    return [{score, item: {kind, id: hit.id, name, year, image, detail} as Suggestion}];
  }).sort((a, b) => b.score - a.score);
  const out: Suggestion[] = [];
  let people = 0;
  for (const {item} of scored) {
    if (out.some(o => o.kind === item.kind && o.id === item.id)) continue;
    if (item.kind === "person" && ++people > MAX_PEOPLE) continue;
    out.push(item);
    if (out.length === MAX) break;
  }
  return out;
}

// Genres offered for a Type: series genres for Series, film genres for Movies and People, both for Everything.
type Genre = {id: number; name: string};
export function genresFor(type: "all" | "movie" | "tv" | "person", movie: Genre[], tv: Genre[]) {
  if (type === "tv") return tv;
  return type === "all" ? [...movie, ...tv.filter(g => !movie.some(m => m.id === g.id))] : movie;
}
