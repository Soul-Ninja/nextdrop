import assert from "node:assert/strict";
import test from "node:test";
import { genresFor, matchStrength, normalize, rankSuggestions } from "../src/lib/public/suggest";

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

test("the genre list follows the chosen type", () => {
  const movie = [{id: 28, name: "Action"}, {id: 18, name: "Drama"}];
  const tv = [{id: 18, name: "Drama"}, {id: 10766, name: "Soap"}];
  assert.deepEqual(genresFor("movie", movie, tv).map(g => g.name), ["Action", "Drama"]);
  assert.deepEqual(genresFor("tv", movie, tv).map(g => g.name), ["Drama", "Soap"]);
  assert.deepEqual(genresFor("all", movie, tv).map(g => g.name), ["Action", "Drama", "Soap"]);
});
