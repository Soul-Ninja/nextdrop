import { createHash } from "node:crypto";
import { z } from "zod";
import type { SourceAdapter } from "./adapter";
import { request, retry } from "./http";

const validators = z.object({ etag: z.string().optional(), modified: z.string().optional() });
const checkpoint = z.object({
  last: z.int().positive(),
  validators: z.record(z.string(), validators),
});
const dates = z.object({
  iso_3166_1: z.string().regex(/^[A-Z]{2}$/),
  release_dates: z.array(z.object({
    type: z.int().min(1).max(6), release_date: z.iso.datetime({ offset: true }),
    iso_639_1: z.string().nullish(), note: z.string().nullish(),
  })),
});
const offers = z.array(z.object({ provider_id: z.int().positive(), provider_name: z.string().min(1) }));
const availability = z.object({
  link: z.httpUrl(), flatrate: offers.optional(), rent: offers.optional(),
  buy: offers.optional(), free: offers.optional(), ads: offers.optional(),
});

export function tmdb(sourceId: string, kind: string, ids: number[], token: string,
  read = request): SourceAdapter {
  const providers = kind === "tmdb_watch_providers";
  if ((!providers && kind !== "tmdb_release_dates") || !token || !ids.length)
    throw new Error("invalid configuration");

  return { async fetch(cursor) {
    const state = cursor === null ? { last: 0, validators: {} } : checkpoint.parse(JSON.parse(cursor));
    const id = z.int().positive().parse(ids.find(value => value > state.last) ?? ids[0]);
    const endpoint = providers ? "watch/providers" : "release_dates";
    const url = new URL(`https://api.themoviedb.org/3/movie/${id}/${endpoint}`);
    const prior = state.validators[id];
    const headers: Record<string, string> = { Authorization: "Bearer " + token };
    if (prior?.etag) headers["If-None-Match"] = prior.etag;
    if (prior?.modified) headers["If-Modified-Since"] = prior.modified;
    const reply = await retry(() => read(url, headers));
    const nextCursor = () => JSON.stringify({ last: id, validators: state.validators });
    if (reply.status === 304) {
      if (!prior?.etag && !prior?.modified) throw new Error("unexpected 304");
      return { items: [], nextCursor: nextCursor() };
    }
    const payload = z.object({ id: z.literal(id), results: z.unknown() }).parse(JSON.parse(reply.body));
    const india = providers
      ? z.record(z.string(), availability).parse(payload.results).IN
      : z.array(dates).parse(payload.results).filter(row => row.iso_3166_1 === "IN");
    const excerpt = JSON.stringify(india ?? null);
    state.validators[id] = { etag: reply.etag, modified: reply.modified };
    return {
      nextCursor: nextCursor(),
      items: [{
        // The public TMDB page people can open, as discovery stores it; the API address needs a token.
        source_id: sourceId, external_id: String(id),
        canonical_url: `https://www.themoviedb.org/movie/${id}/${providers ? "watch" : "releases"}`,
        origin_key: (providers ? "justwatch:" : "tmdb:") + "movie:" + id + ":IN",
        content_hash: createHash("sha256").update(excerpt).digest("hex"),
        permitted_excerpt: excerpt, published_at: null, updated_at: null,
        fetched_at: new Date().toISOString(),
      }],
    };
  }};
}
