import "server-only";
import { pagedFeed } from "../sources/catalog";
import { cached, tmdbToken } from "./cache";
import { movie, person, series } from "./catalog";
import type { Status } from "./library";
import { buildProfile, favouriteCast, favouriteMakers, favouriteThemes, keyOf, movieFeatures, pickDiverse, score, seriesFeatures,
  topGenres, WEIGHT, type Features, type Ref, type Scored, type Seed } from "./taste";

// Builds "For you" from a library sent in a POST body. Nothing is stored except TMDB reads in the existing caches
// (and the answer itself for 30 minutes, keyed by a hash of the list), so the same library gives the same answer.
export type LibraryItem = Ref & {status: Status; fav: boolean};
export type Pick = {type: "movie" | "tv"; id: number; title: string; poster: string | null; year: string; rating: number; reason: string; gem: boolean};
export type Section = {id: string; title: string; items: Pick[]};
export type Recommendations = {sections: Section[]; need: number};

const MAX_SEEDS = 20, MAX_DETAILS = 36, MIN_WEIGHT = 2;

async function features(ref: Ref): Promise<Features | null> {
  const detail = ref.type === "movie" ? await movie(ref.id).catch(() => null) : await series(ref.id).catch(() => null);
  if (!detail) return null;
  return "title" in detail ? movieFeatures(detail) : seriesFeatures(detail);
}
// A few TMDB reads at a time: polite to TMDB and enough to finish in about a second when the caches are warm.
async function inBatches<T, R>(items: T[], size: number, run: (item: T) => Promise<R>) {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) out.push(...await Promise.all(items.slice(i, i + size).map(run)));
  return out;
}

export function recommend(items: LibraryItem[]) {
  const key = items.map(i => `${keyOf(i)}:${i.status}:${i.fav ? 1 : 0}`).sort().join(",");
  return cached("rec:" + key, () => build(items), 30 * 60 * 1000);
}

async function build(items: LibraryItem[]): Promise<Recommendations> {
  const weightOf = (i: LibraryItem): number => i.fav ? WEIGHT.fav : WEIGHT[i.status];
  const strongest = [...items].sort((a, b) => weightOf(b) - weightOf(a)).slice(0, MAX_SEEDS);
  const total = strongest.reduce((s, i) => s + weightOf(i), 0);
  // Too little to learn from yet: say how much more weight is needed (one watched title, or a few plans).
  if (total < MIN_WEIGHT) return {sections: [], need: MIN_WEIGHT - total};

  const seeds = (await inBatches(strongest, 8, async item => {
    const f = await features(item);
    return f ? {features: f, weight: weightOf(item), fav: item.fav} as Seed : null;
  })).filter((s): s is Seed => s !== null);
  const profile = buildProfile(seeds);
  const saved = new Set(items.map(keyOf));

  // Candidates and where each came from: TMDB's own "recommended" and "similar" lists for each saved title,
  // the filmographies of people the library keeps returning to, and one themed look outside the usual genres.
  const pool = new Map<string, {ref: Ref; prior: number; relatedBy: Seed[]; source: Set<string>}>();
  const offer = (ref: Ref, prior: number, source: string, seed?: Seed) => {
    const k = keyOf(ref);
    if (saved.has(k)) return;
    const c = pool.get(k) ?? {ref, prior: 0, relatedBy: [], source: new Set()};
    c.prior += prior; c.source.add(source);
    if (seed && !c.relatedBy.includes(seed)) c.relatedBy.push(seed);
    pool.set(k, c);
  };
  for (const seed of seeds) seed.features.related.forEach((ref, rank) => offer(ref, seed.weight * (1 - rank / 50), "related", seed));

  const people = [...favouriteMakers(profile).slice(0, 2).map(t => ({...t, maker: true})), ...favouriteCast(profile).slice(0, 3).map(t => ({...t, maker: false}))];
  await inBatches(people, 5, async who => {
    const credits = (await person(who.id).catch(() => null))?.combined_credits;
    if (!credits) return;
    const roles = who.maker ? credits.crew.filter(c => c.job === "Director" || c.job === "Creator") : credits.cast.filter(c => !/\b(himself|herself|self)\b/i.test(c.character));
    roles.filter(c => (c.media_type === "movie" || c.media_type === "tv") && c.vote_count >= 100)
      .sort((a, b) => b.vote_count - a.vote_count).slice(0, 10)
      .forEach(c => offer({type: c.media_type as "movie" | "tv", id: c.id}, who.weight * 0.6, "person"));
  });

  const themes = favouriteThemes(profile).slice(0, 3);
  const usual = topGenres(profile).slice(0, 2);
  if (themes.length && usual.length) {
    const params = {with_keywords: themes.map(t => t.id).join("|"), without_genres: usual.map(g => g.id).join(","),
      "vote_count.gte": "200", sort_by: "vote_average.desc", include_adult: "false"};
    const found = await cached("discover:explore:" + new URLSearchParams(params), () => pagedFeed(tmdbToken(), "/discover/movie", params), 24 * 3600 * 1000).catch(() => null);
    found?.items.forEach(c => offer({type: "movie", id: c.id}, 1, "explore"));
  }

  // Score the strongest candidates in full; keep a few person and exploration picks in the shortlist too.
  const ranked = [...pool.values()].sort((a, b) => b.prior - a.prior);
  const shortlist = [...new Set([...ranked.slice(0, MAX_DETAILS - 10), ...ranked.filter(c => c.source.has("person")).slice(0, 6),
    ...ranked.filter(c => c.source.has("explore")).slice(0, 4)])];
  const scored = (await inBatches(shortlist, 8, async c => {
    const f = await features(c.ref);
    return f && f.poster ? {scored: score(profile, f, c.relatedBy), c} : null;
  })).filter((x): x is {scored: Scored; c: (typeof shortlist)[number]} => x !== null && x.scored.reason !== "");

  const all = scored.map(x => x.scored).sort((a, b) => b.score - a.score);
  const taken = new Set<string>();
  const sections: Section[] = [];
  const pick = (x: Scored): Pick => ({type: x.features.type, id: x.features.id, title: x.features.title, poster: x.features.poster,
    year: x.features.year, rating: Math.round(x.features.rating * 10) / 10, reason: x.reason, gem: x.gem});
  const push = (id: string, title: string, list: Scored[]) => { if (list.length >= 3) sections.push({id, title, items: list.map(pick)}); };

  push("for-you", "Recommended for you", pickDiverse(all, 12, taken));
  const loved = [...seeds].sort((a, b) => b.weight - a.weight)[0];
  if (loved) push("because", `Because you ${loved.fav ? "loved" : "liked"} ${loved.features.title}`,
    all.filter(x => !taken.has(keyOf(x.features)) && x.factors.some(f => f.key === "seed:" + keyOf(loved.features))).slice(0, 10)
      // The heading already names the title, so each card gives its next-best reason.
      .map(x => ({...x, reason: [...x.factors].filter(f => !f.key.startsWith("seed:")).sort((a, b) => b.score - a.score)[0]?.reason ?? x.reason}))
      .filter(x => (taken.add(keyOf(x.features)), true)));
  push("people", "From people you keep watching", pickDiverse(all.filter(x => x.factors.some(f => f.key.startsWith("cast:") || f.key.startsWith("maker:")))
    .map(x => ({...x, reason: x.factors.filter(f => f.key.startsWith("cast:") || f.key.startsWith("maker:")).sort((a, b) => b.score - a.score)[0].reason})), 10, taken));
  // Outside the three genres the library leans on most, but still linked by a person, theme, franchise or title.
  const usualIds = new Set(topGenres(profile).slice(0, 3).map(g => g.id));
  push("different", "Something different", pickDiverse(all.filter(x => x.features.genres.length && !x.features.genres.some(g => usualIds.has(g.id)))
    .map(x => ({...x, reason: [...x.factors].filter(f => f.key !== "genre" && f.key !== "pair").sort((a, b) => b.score - a.score)[0]?.reason ?? "",
      score: x.score + x.features.rating * 0.2})), 10, taken));
  return {sections, need: 0};
}
