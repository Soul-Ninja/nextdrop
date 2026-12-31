import assert from "node:assert/strict";
import test from "node:test";
import { matchStrength, normalize, rankSuggestions } from "../src/lib/public/suggest";
import { choosing, findParams, parseFind } from "../src/lib/public/find";

test("typed text compares without accents, case or punctuation", () => {
  assert.equal(normalize("Amélie"), "amelie");
  assert.equal(normalize("Spider-Man: No Way Home"), "spider man no way home");
  assert.equal(normalize("पुष्पा 2"), normalize("पुष्पा 2"));
  assert.ok(normalize("पुष्पा").length > 0, "non-Latin letters are kept");
});

test("a whole match beats a prefix, a prefix beats a word inside, and unseen matches rank last", () => {
  assert.equal(matchStrength("Aven", "aven"), 1);
  assert.ok(matchStrength("Avengers: Endgame", "aven") > matchStrength("The Avengers", "aven"));
  assert.equal(matchStrength("The Dark Knight", "dark kn"), 0.65);
  assert.equal(matchStrength("Cookies", "aven"), 0.2);
  assert.equal(matchStrength("Anything", "  "), 0);
});

const movie = (id: number, title: string, popularity: number, vote_count = 1000, poster: string | null = "/p.jpg") =>
  ({id, media_type: "movie", title, popularity, vote_count, poster_path: poster, release_date: "2019-04-24"});

test("a popular prefix match outranks an obscure exact word", () => {
  const ranked = rankSuggestions([movie(1, "Aven", 0, 2), movie(2, "Avengers: Endgame", 65, 26000), movie(3, "Cookies", 1, 10)], "aven");
  assert.deepEqual(ranked.map(r => r.id), [2, 1, 3]);
  assert.equal(ranked[0].detail, "Movie · 2019");
});

test("people are capped, duplicates dropped and titles without art sink", () => {
  const person = (id: number) => ({id, media_type: "person", name: "Shah " + id, popularity: 50, profile_path: "/f.jpg",
    known_for_department: "Acting", known_for: [{title: "Film"}]});
  const ranked = rankSuggestions([person(1), person(2), person(3), person(4), movie(9, "Shahrzad", 50), movie(9, "Shahrzad", 50),
    movie(10, "Shah Bare", 50, 1000, null)], "shah");
  assert.equal(ranked.filter(r => r.kind === "person").length, 3);
  assert.equal(ranked.filter(r => r.id === 9).length, 1);
  assert.equal(ranked.at(-1)!.id, 10);
  assert.equal(ranked.find(r => r.kind === "person")!.detail, "Acting · Film");
});

test("Find drops unknown values instead of passing them to TMDB", () => {
  const f = parseFind({type: "tv", mood: "scary", lang: "xx", era: "1800s", length: "mid", sort: "random", p: ["8", "8", "-1", "abc", "119"], page: "9999"});
  assert.deepEqual(f, {type: "tv", mood: null, lang: null, era: null, length: null, sort: "popular", providers: [8, 119], page: 500});
  assert.equal(choosing(parseFind({})), false);
  assert.equal(choosing(parseFind({mood: "laugh"})), true);
});

test("Find maps a mood, language, era, length and platforms onto discover filters, released titles only", () => {
  const params = findParams(parseFind({mood: "thrill", lang: "ml", era: "2010s", length: "short", p: ["8", "119"]}), "IN", "2026-12-31");
  assert.equal(params.with_genres, "53|28");
  assert.equal(params.without_genres, "16,10751");
  assert.equal(params.with_original_language, "ml");
  assert.equal(params["primary_release_date.gte"], "2010-01-01");
  assert.equal(params["primary_release_date.lte"], "2019-12-31");
  assert.equal(params["with_runtime.lte"], "100");
  assert.equal(params.with_watch_providers, "8|119");
  assert.equal(params.watch_region, "IN");
  assert.equal(params.with_watch_monetization_types, "flatrate|free|ads", "rent and buy do not count as on a platform");
  assert.equal(params["vote_count.gte"], "10", "regional titles get a lower vote floor");
  const series = findParams(parseFind({type: "tv", mood: "mind", era: "new", sort: "best"}), "IN", "2026-12-31");
  assert.equal(series.with_genres, "10765|9648");
  assert.equal(series["first_air_date.gte"], "2024-12-31");
  assert.equal(series["first_air_date.lte"], "2026-12-31");
  assert.equal(series.sort_by, "vote_average.desc");
  assert.equal(series["vote_count.gte"], "200");
});
