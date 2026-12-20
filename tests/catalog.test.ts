import assert from "node:assert/strict";
import test from "node:test";
import { countdown, confidenceLabel, formatRelease, primary, todayIn, type ReleaseInfo } from "../src/lib/public/release";
import { keyCrew, movieDetails, movieReleases, seriesDetails, seriesReleases, trailer, watchOptions } from "../src/lib/sources/catalog";

const base: ReleaseInfo = {kind: "theatrical", region: "IN", date: null, at: null, precision: "unknown", confidence: "listed",
  provider: null, label: null, source: {name: "TMDB", url: "https://www.themoviedb.org/movie/1"}, checkedAt: "2026-12-20T00:00:00Z"};
const at = (over: Partial<ReleaseInfo>) => ({...base, ...over});

test("countdowns evolve with precision and never claim more than the source says", () => {
  const today = "2026-12-20";
  // Stage 1: only a month is known. Count to the window start, marked estimated.
  const month = at({precision: "month", date: "2027-03-01", confidence: "estimated"});
  assert.deepEqual(countdown(month, today), {mode: "days", days: 71, estimated: true});
  assert.equal(confidenceLabel(month), "Estimated · month announced");
  assert.equal(formatRelease(month), "March 2027");
  // Inside the month without a date: no countdown number, and not "released".
  assert.deepEqual(countdown(month, "2027-03-10"), {mode: "window"});
  assert.equal(countdown(month, "2027-04-02"), null);
  // Stage 2: an exact date replaces the estimate; whole days only.
  const exact = at({precision: "day", date: "2027-03-18", confidence: "confirmed"});
  assert.deepEqual(countdown(exact, today), {mode: "days", days: 88, estimated: false});
  assert.deepEqual(countdown(exact, "2027-03-18"), {mode: "today"});
  assert.deepEqual(countdown(exact, "2027-03-19"), {mode: "released"});
  // Stage 3: an official time gives a clock.
  const timed = at({precision: "time", at: "2027-03-18T12:30:00+05:30"});
  assert.equal(countdown(timed, today, Date.parse("2027-03-18T06:00:00Z"))?.mode, "clock");
  assert.equal(countdown(timed, today, Date.parse("2027-03-18T07:01:00Z"))?.mode, "released");
  // Year only, and unknown.
  assert.deepEqual(countdown(at({precision: "year", date: "2028-01-01", confidence: "estimated"}), today), {mode: "days", days: 377, estimated: true});
  assert.equal(countdown(at({precision: "unknown"}), today), null);
  assert.equal(countdown(at({precision: "day", date: "0000-01-01"}), today), null);
  assert.equal(formatRelease(at({precision: "unknown"})), "Date to be announced");
});

test("today follows the visitor's zone, and the primary release is the soonest upcoming one", () => {
  assert.equal(todayIn("Asia/Kolkata", new Date("2026-12-19T19:00:00Z")), "2026-12-20");
  assert.equal(todayIn("America/Los_Angeles", new Date("2026-12-19T19:00:00Z")), "2026-12-19");
  const list = [at({precision: "day", date: "2026-11-01"}), at({precision: "day", date: "2027-02-01"}), at({precision: "day", date: "2027-01-05"})];
  assert.equal(primary(list, "2026-12-20")?.date, "2027-01-05");
  assert.equal(primary(list.slice(0, 1), "2026-12-20")?.date, "2026-11-01");
  assert.equal(primary([], "2026-12-20"), null);
});

const movieFixture = {
  id: 7, title: "Synthetic Feature", release_date: "2027-01-05", poster_path: "/p.jpg", backdrop_path: "javascript:alert(1)",
  genres: [{id: 1, name: "Action"}], runtime: 120,
  release_dates: {results: [
    {iso_3166_1: "IN", release_dates: [{type: 3, release_date: "2027-01-05T00:00:00.000Z"}, {type: 4, release_date: "2027-03-01T00:00:00.000Z"}]},
    {iso_3166_1: "US", release_dates: [{type: 3, release_date: "2026-12-25T00:00:00.000Z"}, {type: 9, release_date: "2026-12-01"}]},
  ]},
  credits: {cast: [{id: 1, name: "A", character: "Hero", profile_path: "/a.jpg", order: 0}, {bad: true}],
    crew: [{id: 2, name: "D", job: "Director", department: "Directing", profile_path: null},
      {id: 2, name: "D", job: "Screenplay", department: "Writing", profile_path: null}, {id: 3, name: "C", job: "Original Music Composer", department: "Sound", profile_path: null}]},
  videos: {results: [{site: "YouTube", type: "Trailer", official: false, key: "bbbbbbbbbbb"}, {site: "YouTube", type: "Trailer", official: true, key: "ccccccccccc"}]},
  "watch/providers": {results: {
    US: {link: "https://www.themoviedb.org/movie/7/watch?locale=US", flatrate: [{provider_id: 8, provider_name: "Netflix", logo_path: "/n.png"}]},
    IN: {link: "https://evil.example/x", rent: [{provider_id: 2, provider_name: "Apple TV", logo_path: "/a.png"}]},
  }},
};
const reader = (body: unknown, status = 200) => async () => ({status, body: JSON.stringify(body)});

test("movie details are validated, regional and honest about what TMDB lists", async () => {
  const movie = (await movieDetails("token", 7, reader(movieFixture)))!;
  assert.equal(movie.backdrop_path, null);
  assert.equal(movie.credits.cast.length, 1);
  const releases = movieReleases(movie, "2026-12-20T00:00:00Z");
  assert.deepEqual(releases.filter(r => r.region === "IN").map(r => [r.kind, r.date, r.precision, r.confidence]),
    [["theatrical", "2027-01-05", "day", "listed"], ["digital", "2027-03-01", "day", "listed"]]);
  assert.equal(releases.some(r => r.at !== null), false);
  // US streaming never leaks into India; untrusted watch links are dropped.
  const india = watchOptions(movie["watch/providers"], "IN");
  assert.deepEqual([india.stream.length, india.rent.map(p => p.name), india.link], [0, ["Apple TV"], null]);
  assert.deepEqual(watchOptions(movie["watch/providers"], "FR"), {link: null, stream: [], rent: [], buy: []});
  assert.equal(watchOptions(movie["watch/providers"], "US").stream[0].name, "Netflix");
  assert.deepEqual(keyCrew(movie.credits.crew).map(c => [c.name, c.jobs]), [["D", ["Director", "Screenplay"]], ["C", ["Music"]]]);
  assert.equal(trailer(movie.videos.results)?.key, "ccccccccccc");
  assert.equal(await movieDetails("token", 8, reader({}, 404)), null);
  assert.equal(await movieDetails("token", 9, reader({...movieFixture, adult: true})), null);
  assert.equal(await movieDetails("token", 10, reader({id: 10})), null);
  await assert.rejects(movieDetails("", 7, reader(movieFixture)));
});

test("series releases include the next episode and each later season premiere", async () => {
  const show = (await seriesDetails("token", 5, reader({id: 5, name: "Synthetic Show", first_air_date: "2022-08-21",
    next_episode_to_air: {air_date: "2027-01-10", season_number: 3, episode_number: 4, name: "Four"},
    seasons: [{season_number: 1, name: "Season 1", air_date: "2022-08-21"}, {season_number: 2, name: "Season 2", air_date: "2024-06-16"},
      {season_number: 3, name: "Season 3", air_date: "2026-12-01"}]})))!;
  const releases = seriesReleases(show, "2026-12-20T00:00:00Z");
  assert.deepEqual(releases.map(r => [r.kind, r.date, r.label]), [["tv", "2022-08-21", "Series premiere"],
    ["tv", "2024-06-16", "Season 2 premiere"], ["tv", "2026-12-01", "Season 3 premiere"], ["air", "2027-01-10", "S3 E4"]]);
  assert.equal(primary(releases, "2026-12-20")?.label, "S3 E4");
});

test("feeds drop adult and untitled rows, and platforms exclude stores for the visitor's country", async () => {
  const { feed, streamingServices } = await import("../src/lib/sources/catalog");
  const rows = await feed("token", "/trending/all/day", {}, reader({page: 1, results: [
    {id: 1, title: "Film", media_type: "movie", poster_path: "/a.jpg"}, {id: 2, name: "Show", media_type: "tv", poster_path: "/b.jpg"},
    {id: 3, title: "Adult", adult: true, poster_path: "/c.jpg"}, {id: 4, poster_path: "/d.jpg"}, {nonsense: true}]}));
  assert.deepEqual(rows.map(r => r.id), [1, 2]);
  assert.deepEqual(await feed("token", "/x", {}, reader({error: "nope"})), []);
  const seen: string[] = [];
  const services = await streamingServices("token", "IN", async url => {
    seen.push(url.pathname + "?" + url.searchParams.get("watch_region"));
    return {status: 200, body: JSON.stringify({results: url.pathname.endsWith("/tv") ? [
      {provider_id: 8, provider_name: "Netflix", logo_path: "/n.png", display_priorities: {IN: 1}},
      {provider_id: 237, provider_name: "Sony Liv", logo_path: "/s.png", display_priorities: {IN: 12}},
    ] : [
      {provider_id: 8, provider_name: "Netflix", logo_path: "/n.png", display_priorities: {IN: 2}},
      {provider_id: 2, provider_name: "Apple TV Store", logo_path: "/a.png", display_priorities: {IN: 3}},
      {provider_id: 999, provider_name: "Only US", logo_path: "/u.png", display_priorities: {US: 1}},
      {provider_id: 119, provider_name: "Amazon Prime Video", logo_path: "/p.png", display_priorities: {IN: 4}},
    ]})};
  });
  assert.deepEqual(seen.sort(), ["/3/watch/providers/movie?IN", "/3/watch/providers/tv?IN"]);
  assert.deepEqual(services.map(s => [s.name, s.priority]), [["Netflix", 1], ["Amazon Prime Video", 4], ["Sony Liv", 12]]);
});
