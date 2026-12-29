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

test("search and browse filters parse safely and map to the TMDB query they can honour", async () => {
  const { browseKinds, browsing, discoverParams, ignoredInSearch, narrow, parseFilters, searchRequest } = await import("../src/lib/public/filters");
  // Malformed and repeated values fall back to no filter.
  const junk = parseFilters({q: ["  dune   part ", "x"], type: "film", genre: "0", year: "1800", provider: "8x", release: "imax", status: "soon", page: "999"}, 2026);
  assert.deepEqual(junk, {q: "dune part", type: "all", genre: null, year: null, provider: null, release: "any", status: "any", page: 1});
  assert.equal(browsing(junk), false);
  const f = parseFilters({type: "movie", genre: "28", year: "2027", provider: "8", release: "digital", status: "upcoming", page: "2"}, 2026);
  assert.equal(browsing(f), true);
  // A regional release type dates the film by that country's release, and a year meets "upcoming" at its later bound.
  assert.deepEqual(discoverParams(f, "IN", "2026-12-20", "movie"), {include_adult: "false", sort_by: "popularity.desc", page: "2",
    region: "IN", with_release_type: "4", "release_date.gte": "2027-01-01", "release_date.lte": "2027-12-31", with_genres: "28",
    watch_region: "IN", with_watch_providers: "8", with_watch_monetization_types: "flatrate|free|ads"});
  const released = parseFilters({status: "released", year: "2027"}, 2026);
  assert.deepEqual(discoverParams(released, "IN", "2026-12-20", "tv"), {include_adult: "false", sort_by: "popularity.desc", page: "1",
    "first_air_date.gte": "2027-01-01", "first_air_date.lte": "2026-12-20"});
  assert.equal(discoverParams(parseFilters({status: "upcoming"}, 2026), "IN", "2026-12-20", "movie")["primary_release_date.gte"], "2026-12-21");
  // Series have no release types; a genre only one catalogue has keeps that catalogue alone; people are search-only.
  assert.deepEqual(browseKinds(parseFilters({release: "theatrical"}, 2026), [28], [10759]), ["movie"]);
  assert.deepEqual(browseKinds(parseFilters({genre: "10759"}, 2026), [28, 18], [10759, 18]), ["tv"]);
  assert.deepEqual(browseKinds(parseFilters({genre: "18"}, 2026), [28, 18], [10759, 18]), ["movie", "tv"]);
  assert.deepEqual(browseKinds(parseFilters({type: "person", genre: "18"}, 2026), [18], [18]), []);
  // Search: years are native to film and series search; other filters narrow the page; platform cannot apply.
  const s = parseFilters({q: "dune", type: "movie", year: "2026", provider: "8"}, 2026);
  assert.deepEqual(searchRequest(s), {path: "/search/movie", params: {query: "dune", include_adult: "false", page: "1", primary_release_year: "2026"}});
  assert.equal(searchRequest(parseFilters({q: "x"}, 2026)).path, "/search/multi");
  assert.deepEqual(ignoredInSearch(s), ["platform"]);
  const hits = [{media_type: "movie", genre_ids: [18], release_date: "2027-03-01"}, {media_type: "movie", genre_ids: [28], release_date: "2020-01-01"},
    {media_type: "tv", genre_ids: [18], first_air_date: null}, {media_type: "person"}];
  assert.equal(narrow(hits, parseFilters({q: "x"}, 2026), "2026-12-20").length, 4);
  assert.deepEqual(narrow(hits, parseFilters({q: "x", genre: "18", status: "upcoming"}, 2026), "2026-12-20"), [hits[0]]);
  assert.deepEqual(narrow(hits, parseFilters({q: "x", type: "movie", status: "released"}, 2026), "2026-12-20"), [hits[1]]);
});

test("search pages keep people, mark them, and report page counts", async () => {
  const { pagedFeed, isPerson } = await import("../src/lib/sources/catalog");
  const multi = await pagedFeed("token", "/search/multi", {}, reader({total_pages: 900, total_results: 3, results: [
    {id: 1, title: "Film", media_type: "movie", poster_path: "/a.jpg", genre_ids: [18]},
    {id: 2, name: "Actor", media_type: "person", profile_path: "/p.jpg", known_for_department: "Acting", known_for: [{id: 1, title: "Film", poster_path: "/a.jpg"}]},
    {id: 3, name: "Adult", media_type: "person", adult: true}, {id: 4, media_type: "person"}]}));
  assert.deepEqual(multi.items.map(i => [i.id, isPerson(i)]), [[1, false], [2, true]]);
  assert.equal(multi.pages, 500);
  const people = await pagedFeed("token", "/search/person", {}, reader({results: [{id: 5, name: "Director", known_for_department: "Directing"}]}));
  assert.equal(isPerson(people.items[0]), true);
});

test("watchlist dates keep cinemas and digital apart", async () => {
  const { splitReleases } = await import("../src/lib/public/release");
  const cinema = at({kind: "theatrical", precision: "day", date: "2026-12-05"});
  const digital = at({kind: "digital", precision: "day", date: "2027-01-30"});
  const split = splitReleases([cinema, digital, at({kind: "physical", precision: "day", date: "2027-03-01"})], "2026-12-20");
  assert.deepEqual([split.cinema?.date, split.digital?.date, split.next?.date], ["2026-12-05", "2027-01-30", "2027-01-30"]);
  // Nothing dated: nothing shown, rather than a guess.
  assert.deepEqual(splitReleases([at({kind: "digital"})], "2026-12-20"), {cinema: null, digital: null, next: null});
  const air = at({kind: "air", region: null, precision: "day", date: "2027-01-08", label: "S2 E3"});
  assert.equal(splitReleases([air], "2026-12-20").next?.label, "S2 E3");
});

test("Movie of the Night arrivals are dated in the country's calendar, validated and bounded", async () => {
  const { upcomingArrivals, arrivalRelease } = await import("../src/lib/sources/motn");
  const seen: string[] = [];
  const service = {id: "netflix", name: "Netflix"};
  const pages = [
    {hasMore: true, nextCursor: "c1", shows: {"1": {tmdbId: "movie/10", title: "Film"}, "2": {tmdbId: "tv/20", title: "Show"}, "3": {title: "No TMDB id"}},
      changes: [
        // 21:00 UTC on 22 Dec is 23 Dec in India.
        {changeType: "upcoming", itemType: "show", showId: "1", showType: "movie", service, streamingOptionType: "subscription", timestamp: Date.UTC(2026, 11, 22, 21) / 1000, link: "https://www.netflix.com/title/1"},
        {changeType: "upcoming", itemType: "show", showId: "2", showType: "series", service: {id: "prime", name: "Prime Video"}, streamingOptionType: "addon",
          addon: {name: "Lionsgate Play"}, timestamp: Date.UTC(2026, 11, 30, 8) / 1000, link: "javascript:alert(1)"},
        // No exact date, no TMDB id, malformed: all dropped.
        {changeType: "upcoming", itemType: "show", showId: "1", showType: "movie", service, streamingOptionType: "subscription"},
        {changeType: "upcoming", itemType: "show", showId: "3", showType: "movie", service, streamingOptionType: "subscription", timestamp: 1798358400},
        {changeType: "upcoming", itemType: "show", showId: "1", showType: "movie", service: {id: "BAD ID", name: "x"}, streamingOptionType: "subscription", timestamp: 1},
      ]},
    {hasMore: true, nextCursor: "c2", shows: {}, changes: []},
    {hasMore: false, shows: {}, changes: []},
  ];
  const list = await upcomingArrivals("key", "IN", "Asia/Kolkata", ["netflix", "prime"], 2, async url => {
    seen.push(url.searchParams.get("cursor") ?? "-");
    assert.equal(url.origin + url.pathname, "https://api.movieofthenight.com/v4/changes");
    assert.equal(url.searchParams.get("include_unknown_dates"), null);
    return {status: 200, body: JSON.stringify(pages[seen.length - 1])};
  });
  assert.deepEqual(seen, ["-", "c1"], "stops at the page budget");
  assert.deepEqual(list.map(a => [a.type, a.id, a.serviceName, a.date, a.link]), [
    ["movie", 10, "Netflix", "2026-12-23", "https://www.netflix.com/title/1"],
    ["tv", 20, "Lionsgate Play on Prime Video", "2026-12-30", null]]);
  const info = arrivalRelease(list[0], "IN", "2026-12-21T00:00:00Z");
  assert.deepEqual([info.kind, info.provider, info.precision, info.confidence, info.source.name], ["streaming", "Netflix", "day", "listed", "Movie of the Night"]);
  // A refusal (e.g. quota spent) is one request, not retried.
  let calls = 0;
  await assert.rejects(upcomingArrivals("key", "IN", "Asia/Kolkata", ["netflix"], 6, async () => { calls++; return {status: 429, body: ""}; }));
  assert.equal(calls, 1);
  await assert.rejects(upcomingArrivals("", "IN", "Asia/Kolkata", ["netflix"], 6));
});

test("release-day clocks count to midnight in the visitor's zone", async () => {
  const { dayStart } = await import("../src/lib/public/release");
  assert.equal(new Date(dayStart("2026-12-24", "Asia/Kolkata")).toISOString(), "2026-12-23T18:30:00.000Z");
  assert.equal(new Date(dayStart("2027-03-28", "Europe/Paris")).toISOString(), "2027-03-27T23:00:00.000Z"); // DST starts that day
  assert.equal(new Date(dayStart("2027-07-04", "America/New_York")).toISOString(), "2027-07-04T04:00:00.000Z");
});

test("date groups follow the release's own precision and never invent a day", async () => {
  const { dateGroup } = await import("../src/lib/public/release");
  const today = "2026-12-24";
  assert.equal(dateGroup({date: "2026-12-24", precision: "day"}, today), "Today");
  assert.equal(dateGroup({date: "2026-12-25", precision: "day"}, today), "Tomorrow");
  assert.equal(dateGroup({date: "2026-12-30", precision: "day"}, today), "Next 7 days");
  assert.equal(dateGroup({date: "2026-12-31", precision: "day"}, today), "Later in December");
  assert.equal(dateGroup({date: "2027-01-09", precision: "day"}, today), "January 2027");
  assert.equal(dateGroup({date: "2027-02-01", precision: "month"}, today), "February 2027");
  assert.equal(dateGroup({date: "2027-01-01", precision: "year"}, today), "2027");
  assert.equal(dateGroup({date: null, precision: "unknown"}, today), "Date not announced");
});

test("a director listed past 200 crew entries is still found (TMDB lists crew in no set order)", async () => {
  const { movieDetails, keyCrew } = await import("../src/lib/sources/catalog");
  const crew = [...Array.from({length: 500}, (_, i) => ({id: 1000 + i, name: "Grip " + i, job: "Grip", department: "Crew", profile_path: null})),
    {id: 1, name: "Chris Director", job: "Director", department: "Directing", profile_path: null}];
  const read = async () => ({status: 200, body: JSON.stringify({id: 9, title: "Long Crew", release_date: "2014-11-05", genres: [], credits: {cast: [], crew}})});
  const film = await movieDetails("token", 9, read as never);
  assert.ok(film);
  assert.deepEqual(keyCrew(film.credits.crew).map(c => c.name), ["Chris Director"]);
});

test("a TMDB platform name finds its Movie of the Night service only where that catalog is tracked", async () => {
  const { motnServiceIn } = await import("../src/lib/sources/motn");
  const india = ["netflix", "prime", "apple", "mubi"];
  assert.equal(motnServiceIn(india, "Netflix"), "netflix");
  assert.equal(motnServiceIn(india, "Amazon Prime Video"), "prime");
  assert.equal(motnServiceIn(india, "Amazon Prime Video with Ads"), "prime");
  assert.equal(motnServiceIn(india, "Apple TV"), "apple");
  assert.equal(motnServiceIn(india, "MUBI"), "mubi");
  assert.equal(motnServiceIn(india, "JioHotstar"), null);
  assert.equal(motnServiceIn([], "Netflix"), null);
});
