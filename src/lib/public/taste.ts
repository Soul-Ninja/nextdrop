import type { Movie, Series } from "../sources/catalog";

// The taste model behind "For you". Everything here is pure: it reads TMDB details of the visitor's saved titles,
// finds what repeats (people, makers, themes, genre mixes, franchises) and scores candidates against it. A
// preference counts only once the library shows it more than once; one film never makes someone a "favourite actor".

export type Kind = "movie" | "tv";
export type Ref = {type: Kind; id: number};
type Named = {id: number; name: string};
export type Features = {
  type: Kind; id: number; title: string; poster: string | null; year: string; rating: number; votes: number;
  genres: Named[]; keywords: Named[]; leads: (Named & {gender: number})[]; cast: Named[]; makers: Named[];
  collection: Named | null; language: string; related: Ref[];
};
export const keyOf = (ref: Ref) => ref.type + ":" + ref.id;
// TMDB tags that describe production or format rather than story, so they never count as a theme.
const NOT_THEMES = new Set(["duringcreditsstinger", "aftercreditsstinger", "based on novel or book", "sequel", "woman director", "3d", "imax",
  "remake", "based on comic", "based on young adult novel", "live action remake", "prequel", "anime"]);
const themesOf = (list: Named[]) => list.filter(k => !NOT_THEMES.has(k.name.toLowerCase())).slice(0, 20);

export function movieFeatures(m: Movie): Features {
  const cast = [...m.credits.cast].sort((a, b) => a.order - b.order);
  return {type: "movie", id: m.id, title: m.title, poster: m.poster_path, year: (m.release_date ?? "").slice(0, 4),
    rating: m.vote_average, votes: m.vote_count, genres: m.genres, keywords: themesOf(m.keywords.keywords),
    leads: cast.slice(0, 3).map(c => ({id: c.id, name: c.name, gender: c.gender})), cast: cast.slice(0, 10).map(c => ({id: c.id, name: c.name})),
    makers: m.credits.crew.filter(c => c.job === "Director").map(c => ({id: c.id, name: c.name})),
    collection: m.belongs_to_collection, language: m.original_language,
    // TMDB's "recommendations" only: its "similar" list is a loose keyword match and suggests far weaker titles.
    related: m.recommendations.results.map(c => ({type: "movie" as const, id: c.id}))};
}

export function seriesFeatures(s: Series): Features {
  const cast = [...s.aggregate_credits.cast].sort((a, b) => a.order - b.order);
  return {type: "tv", id: s.id, title: s.name, poster: s.poster_path, year: (s.first_air_date ?? "").slice(0, 4),
    rating: s.vote_average, votes: s.vote_count, genres: s.genres, keywords: themesOf(s.keywords.results),
    leads: cast.slice(0, 3).map(c => ({id: c.id, name: c.name, gender: c.gender})), cast: cast.slice(0, 10).map(c => ({id: c.id, name: c.name})),
    makers: s.created_by.map(c => ({id: c.id, name: c.name})), collection: null, language: s.original_language,
    related: s.recommendations.results.map(c => ({type: "tv" as const, id: c.id}))};
}

// How much each shelf says about taste: a Top pick is a strong yes, a plan only an interest.
export const WEIGHT = {fav: 3, watched: 1.5, watching: 0.75, plan: 0.5} as const;
export type Seed = {features: Features; weight: number; fav: boolean};

type Tally = Named & {weight: number; count: number; favs: number};
export type Profile = {
  total: number; seeds: Seed[];
  genres: Map<number, Tally>; pairs: Map<string, {names: [string, string]; weight: number; count: number}>;
  keywords: Map<number, Tally>; cast: Map<number, Tally & {lead: number; gender: number}>; makers: Map<number, Tally>;
  collections: Map<number, Tally>; languages: Map<string, number>;
};

function add(map: Map<number, Tally>, item: Named, seed: Seed) {
  const t = map.get(item.id) ?? {...item, weight: 0, count: 0, favs: 0};
  t.weight += seed.weight; t.count += 1; t.favs += seed.fav ? 1 : 0;
  map.set(item.id, t);
  return t;
}

export function buildProfile(seeds: Seed[]): Profile {
  const p: Profile = {total: 0, seeds, genres: new Map(), pairs: new Map(), keywords: new Map(), cast: new Map(), makers: new Map(),
    collections: new Map(), languages: new Map()};
  for (const seed of seeds) {
    const f = seed.features;
    p.total += seed.weight;
    for (const g of f.genres) add(p.genres, g, seed);
    const gs = [...f.genres].sort((a, b) => a.id - b.id);
    for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) {
      const key = gs[i].id + "+" + gs[j].id;
      const pair = p.pairs.get(key) ?? {names: [gs[i].name, gs[j].name] as [string, string], weight: 0, count: 0};
      pair.weight += seed.weight; pair.count += 1; p.pairs.set(key, pair);
    }
    for (const k of f.keywords) add(p.keywords, k, seed);
    for (const c of f.cast) {
      const lead = f.leads.find(l => l.id === c.id);
      const t = add(p.cast as Map<number, Tally>, c, seed) as Tally & {lead: number; gender: number};
      t.lead = (t.lead ?? 0) + (lead ? 1 : 0); t.gender = lead?.gender || t.gender || 0;
    }
    for (const m of f.makers) add(p.makers, m, seed);
    if (f.collection) add(p.collections, f.collection, seed);
    if (f.language) p.languages.set(f.language, (p.languages.get(f.language) ?? 0) + seed.weight);
  }
  return p;
}

// What the library has shown more than once, strongest first. A Top pick plus any other appearance qualifies.
const repeated = <T extends Tally>(map: Map<number, T>, minWeight: number) =>
  [...map.values()].filter(t => t.count >= 2 && t.weight >= minWeight).sort((a, b) => b.weight - a.weight);
export const favouriteCast = (p: Profile) => repeated(p.cast, 2.5);
export const favouriteMakers = (p: Profile) => repeated(p.makers, 2.5);
export const favouriteThemes = (p: Profile) => repeated(p.keywords, 2);
export const topGenres = (p: Profile) => [...p.genres.values()].sort((a, b) => b.weight - a.weight);

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const yours = (t: {count: number; favs: number}) => t.favs >= 2 ? `${t.favs} of your Top picks` : plural(t.count, "of your title");
const list = (names: string[]) => names.length < 2 ? names[0] : names.slice(0, -1).join(", ") + " and " + names.at(-1);

export type Factor = {key: string; score: number; reason: string};
export type Scored = {features: Features; score: number; factors: Factor[]; reason: string; gem: boolean; group: string};

// Score one candidate: each kind of link adds weight and a reason that names the exact person, theme or title.
export function score(p: Profile, f: Features, relatedBy: Seed[]): Scored {
  const factors: Factor[] = [];
  const share = (id: number) => (p.genres.get(id)?.weight ?? 0) / (p.total || 1);
  const matched = f.genres.map(g => ({g, s: share(g.id)})).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
  const genreFit = Math.min(1, matched.reduce((sum, x) => sum + x.s, 0));
  if (genreFit > 0) factors.push({key: "genre", score: genreFit * 1.8,
    reason: `Matches your taste for ${list(matched.slice(0, 2).map(x => x.g.name))}`});
  const ids = f.genres.map(g => g.id).sort((a, b) => a - b);
  const pair = [...p.pairs.entries()].filter(([, v]) => v.count >= 2).sort((a, b) => b[1].weight - a[1].weight)
    .find(([key]) => { const [a, b] = key.split("+").map(Number); return ids.includes(a) && ids.includes(b); });
  if (pair) factors.push({key: "pair", score: 0.9, reason: `The ${pair[1].names.join(" + ")} mix you keep coming back to`});

  const themes = new Map(favouriteThemes(p).map(t => [t.id, t]));
  const hit = f.keywords.filter(k => themes.has(k.id));
  if (hit.length) factors.push({key: "themes", score: Math.min(2.4, hit.length * 0.8),
    reason: `Themes you return to: ${list(hit.slice(0, 2).map(k => k.name.toLowerCase()))}`});

  const actors = new Map(favouriteCast(p).map(t => [t.id, t]));
  for (const c of f.cast.filter(c => actors.has(c.id)).slice(0, 2)) {
    const t = actors.get(c.id)!;
    const lead = f.leads.some(l => l.id === c.id);
    factors.push({key: "cast:" + c.id, score: Math.min(3.2, 1.4 + t.count * 0.4) * (lead ? 1.25 : 1),
      reason: `${lead ? "Starring" : "With"} ${c.name}, who's in ${yours(t)}`});
  }
  const makers = new Map(favouriteMakers(p).map(t => [t.id, t]));
  for (const m of f.makers.filter(m => makers.has(m.id)).slice(0, 1)) {
    const t = makers.get(m.id)!;
    factors.push({key: "maker:" + m.id, score: Math.min(3.4, 2 + t.count * 0.4),
      reason: `${f.type === "tv" ? "Created" : "Directed"} by ${m.name}, behind ${yours(t)}`});
  }
  const franchise = f.collection && p.collections.get(f.collection.id);
  if (franchise && franchise.weight >= WEIGHT.watched) factors.push({key: "collection:" + franchise.id, score: 2,
    reason: `Part of ${franchise.name}, which you've watched`});

  if (relatedBy.length) {
    const top = [...relatedBy].sort((a, b) => b.weight - a.weight);
    factors.push({key: "seed:" + keyOf(top[0].features), score: Math.min(2.6, relatedBy.reduce((s, x) => s + x.weight, 0) * 0.45),
      reason: relatedBy.length > 1 ? `Linked to ${relatedBy.length} titles in your library, like ${top[0].features.title}`
        : `Because you ${top[0].fav ? "loved" : "saved"} ${top[0].features.title}`});
  }
  // A small, honest quality prior (TMDB votes shrunk toward the middle) so a match is also worth watching.
  const bayes = (f.votes * f.rating + 200 * 6.5) / (f.votes + 200);
  const quality = (bayes - 6.5) * 0.6;
  const best = [...factors].sort((a, b) => b.score - a.score)[0];
  // Reasons that name a person, theme or title explain more than a genre does, so they win close calls.
  const specific = factors.filter(x => x.key !== "genre" && x.score >= (best?.score ?? 0) * 0.7).sort((a, b) => b.score - a.score)[0];
  const lead = specific ?? best;
  const total = factors.reduce((s, x) => s + x.score, 0) + quality;
  return {features: f, score: total, factors, reason: lead?.reason ?? "", gem: f.votes >= 50 && f.votes < 1500 && f.rating >= 7.2,
    group: lead?.key ?? "genre"};
}

// Greedy picks with a variety penalty: the same lead reason, main genre or franchise costs more each time it repeats.
export function pickDiverse(items: Scored[], n: number, taken = new Set<string>()) {
  const pool = items.filter(x => !taken.has(keyOf(x.features)) && x.reason);
  const out: Scored[] = [];
  const seen = {group: new Map<string, number>(), genre: new Map<number, number>(), collection: new Set<number>()};
  while (out.length < n && pool.length) {
    let bestIndex = 0, bestValue = -Infinity;
    pool.forEach((x, i) => {
      const genre = x.features.genres[0]?.id ?? 0;
      const value = x.score - 0.9 * (seen.group.get(x.group) ?? 0) - 0.5 * (seen.genre.get(genre) ?? 0)
        - (x.features.collection && seen.collection.has(x.features.collection.id) ? 2 : 0);
      if (value > bestValue) { bestValue = value; bestIndex = i; }
    });
    const [x] = pool.splice(bestIndex, 1);
    out.push(x);
    taken.add(keyOf(x.features));
    seen.group.set(x.group, (seen.group.get(x.group) ?? 0) + 1);
    const genre = x.features.genres[0]?.id ?? 0;
    seen.genre.set(genre, (seen.genre.get(genre) ?? 0) + 1);
    if (x.features.collection) seen.collection.add(x.features.collection.id);
  }
  return out;
}
