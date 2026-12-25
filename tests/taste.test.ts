import assert from "node:assert/strict";
import test from "node:test";
import { buildProfile, favouriteCast, favouriteMakers, favouriteThemes, pickDiverse, score, WEIGHT, type Features, type Seed } from "../src/lib/public/taste";
import { pageWindow, placeTitle, type Followed } from "../src/lib/public/library";

const g = {scifi: {id: 878, name: "Science Fiction"}, drama: {id: 18, name: "Drama"}, comedy: {id: 35, name: "Comedy"}, thriller: {id: 53, name: "Thriller"}};
const film = (id: number, over: Partial<Features> = {}): Features => ({type: "movie", id, title: "Film " + id, poster: "/p.jpg", year: "2020",
  rating: 7, votes: 3000, genres: [g.drama], keywords: [], leads: [], cast: [], makers: [], collection: null, language: "en", related: [], ...over});
const actor = {id: 1, name: "Ana Lead"}, other = {id: 2, name: "Bo Side"}, director = {id: 9, name: "Dee Rector"};
const seed = (f: Features, weight: number, fav = false): Seed => ({features: f, weight, fav});

test("shelves weigh taste in order: Top pick, watched, watching, plan", () => {
  assert.ok(WEIGHT.fav > WEIGHT.watched && WEIGHT.watched > WEIGHT.watching && WEIGHT.watching > WEIGHT.plan);
});

test("a person or theme becomes a preference only when the library repeats it", () => {
  const once = buildProfile([seed(film(1, {cast: [actor], makers: [director], keywords: [{id: 5, name: "Time Travel"}]}), WEIGHT.fav, true)]);
  assert.equal(favouriteCast(once).length, 0);
  assert.equal(favouriteMakers(once).length, 0);
  assert.equal(favouriteThemes(once).length, 0);
  const twice = buildProfile([
    seed(film(1, {cast: [actor, other], makers: [director], keywords: [{id: 5, name: "Time Travel"}]}), WEIGHT.fav, true),
    seed(film(2, {cast: [actor], makers: [director], keywords: [{id: 5, name: "Time Travel"}]}), WEIGHT.fav, true),
  ]);
  assert.deepEqual(favouriteCast(twice).map(t => t.name), ["Ana Lead"]);
  assert.deepEqual(favouriteMakers(twice).map(t => t.name), ["Dee Rector"]);
  assert.deepEqual(favouriteThemes(twice).map(t => t.name), ["Time Travel"]);
  // Two plans are interest, not taste: they do not make a favourite actor.
  const plans = buildProfile([seed(film(1, {cast: [actor]}), WEIGHT.plan), seed(film(2, {cast: [actor]}), WEIGHT.plan)]);
  assert.equal(favouriteCast(plans).length, 0);
});

test("a candidate with a favourite actor outranks a plain genre match, and the reason names the actor", () => {
  const p = buildProfile([seed(film(1, {cast: [actor], leads: [{...actor, gender: 1}]}), WEIGHT.fav, true),
    seed(film(2, {cast: [actor], leads: [{...actor, gender: 1}]}), WEIGHT.fav, true)]);
  const withActor = score(p, film(10, {cast: [actor], leads: [{...actor, gender: 1}]}), []);
  const genreOnly = score(p, film(11), []);
  assert.ok(withActor.score > genreOnly.score);
  assert.equal(withActor.reason, "Starring Ana Lead, who's in 2 of your Top picks");
  assert.equal(genreOnly.reason, "Matches your taste for Drama");
});

test("directors, franchises and linked titles explain themselves with the real names", () => {
  const saga = {id: 77, name: "The Saga Collection"};
  const p = buildProfile([seed(film(1, {makers: [director], collection: saga}), WEIGHT.watched), seed(film(2, {makers: [director]}), WEIGHT.fav, true)]);
  assert.match(score(p, film(20, {makers: [director]}), []).reason, /^Directed by Dee Rector, behind 2 of your titles$/);
  assert.equal(score(p, film(21, {collection: saga, genres: [g.comedy]}), []).reason, "Part of The Saga Collection, which you've watched");
  const loved = p.seeds[1];
  assert.equal(score(p, film(22, {genres: [g.comedy]}), [loved]).reason, "Because you loved Film 2");
});

test("production tags are not themes: 'sequel' or credits stingers never become a taste", async () => {
  const { movieFeatures } = await import("../src/lib/public/taste");
  const tagged = movieFeatures({id: 1, title: "T", credits: {cast: [], crew: []}, genres: [], recommendations: {results: []}, similar: {results: []},
    keywords: {keywords: [{id: 1, name: "duringcreditsstinger"}, {id: 2, name: "Sequel"}, {id: 3, name: "time travel"}]},
    belongs_to_collection: null, original_language: "en", vote_average: 7, vote_count: 10, poster_path: null, release_date: "2020-01-01"} as never);
  assert.deepEqual(tagged.keywords.map(k => k.name), ["time travel"]);
});

test("no link, no recommendation reason: an unrelated title explains nothing", () => {
  const p = buildProfile([seed(film(1, {genres: [g.drama]}), WEIGHT.watched), seed(film(2, {genres: [g.drama]}), WEIGHT.watched)]);
  assert.equal(score(p, film(30, {genres: [g.comedy]}), []).reason, "");
});

test("picks stay varied: one reason or franchise does not fill the row", () => {
  const p = buildProfile([seed(film(1, {cast: [actor]}), WEIGHT.fav, true), seed(film(2, {cast: [actor]}), WEIGHT.fav, true)]);
  const sameActor = [10, 11, 12, 13].map(id => score(p, film(id, {cast: [actor]}), []));
  const varied = [20, 21].map(id => score(p, film(id, {genres: [g.drama, g.thriller]}), []));
  const picked = pickDiverse([...sameActor, ...varied], 4);
  assert.ok(picked.filter(x => x.group === "cast:1").length < 4);
  assert.ok(picked.some(x => x.group !== "cast:1"));
});

test("library shelves: a Top pick is filed as watched, moving back clears it, and remove deletes", () => {
  const item = {type: "movie" as const, id: 1, title: "A", poster: null, region: "IN", release: null};
  let rows: Followed[] = placeTitle([], item, {status: "plan"}, "t1");
  assert.equal(rows[0].status, "plan");
  rows = placeTitle(rows, item, {fav: true}, "t2");
  assert.deepEqual([rows[0].status, rows[0].fav, rows[0].savedAt], ["watched", true, "t1"]);
  rows = placeTitle(rows, item, {status: "watching"}, "t3");
  assert.deepEqual([rows[0].status, rows[0].fav], ["watching", false]);
  rows = placeTitle(rows, item, {fav: false}, "t4");
  assert.equal(rows[0].status, "watching");
  assert.deepEqual(placeTitle(rows, item, "remove"), []);
});

test("library pages show five numbers around the current page and keep going as the collection grows", () => {
  assert.deepEqual(pageWindow(1, 1), [1]);
  assert.deepEqual(pageWindow(1, 3), [1, 2, 3]);
  assert.deepEqual(pageWindow(1, 9), [1, 2, 3, 4, 5]);
  assert.deepEqual(pageWindow(5, 9), [3, 4, 5, 6, 7]);
  assert.deepEqual(pageWindow(9, 9), [5, 6, 7, 8, 9]);
  assert.deepEqual(pageWindow(12, 40), [10, 11, 12, 13, 14]);
});
