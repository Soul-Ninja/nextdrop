<h1 align="center">NextDrop</h1>

<p align="center">
  <strong>A release radar for India that follows films and series from the cinema to streaming,<br>counted down in your own time zone.</strong>
</p>

<p align="center">
  <a href="https://getnextdrop.vercel.app/in"><strong>Open the live site →</strong></a>
  &nbsp;·&nbsp; No account needed &nbsp;·&nbsp; Your watchlist stays on your device
</p>

<p align="center">
  <img src=".github/readme/home.png" alt="NextDrop homepage: a large countdown to Avengers: Secret Wars with an Up next row of upcoming films" width="100%">
</p>

---

## What it does

When will that film reach cinemas near you, and when can you stream it at home? Release dates are scattered across studio posts, streaming announcements and listing sites, and most of them aren't for your country. NextDrop brings them into one place, region by region, and tells you plainly how sure each date is.

- **Countdowns that don't overclaim.** An exact date counts down to the start of release day in your time zone. A month-only announcement shows a whole-day estimate, labelled as one. Show times are never invented.
- **Cinema, digital and streaming kept apart.** A digital release on TMDB is not treated as "streaming on a subscription". Platforms are named only when a source names them.
- **Every date labelled.** Each date shows its country and whether it is confirmed, listed but not verified, or estimated.
- **What's coming this week, to theatres and to OTT,** with upcoming platform arrivals grouped by day and month.
- **Search that suggests as you type,** ranked by what you typed first, then by what people watch.
- **A personal library.** Save titles to *Plan to watch*, *Watching* or *Watched*, heart your *Top picks*, and get recommendations that explain themselves.
- **Built for phones,** with a bottom tab bar, large tap targets and link previews that work in WhatsApp and other chat apps.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src=".github/readme/ott.png" alt="OTT releases page with arrivals grouped under Tomorrow and Next 7 days"></td>
    <td width="50%"><img src=".github/readme/trending.png" alt="Trending page with the top three as large artwork cards"></td>
  </tr>
  <tr>
    <td><b>OTT releases</b>: upcoming arrivals by platform, grouped by day and month, with Movies and Series filters.</td>
    <td><b>Trending</b>: today's and this week's most-watched titles, led by the top three.</td>
  </tr>
  <tr>
    <td><img src=".github/readme/title.png" alt="Dune: Part Two title page with release status, shelf picker and where to watch"></td>
    <td><img src=".github/readme/search.png" alt="Search page with the year dropdown open"></td>
  </tr>
  <tr>
    <td><b>Title pages</b>: release status, where to watch in your country, cast, crew and trailers. File any title on a shelf from here.</td>
    <td><b>Search and browse</b>: 1.3M+ movies and series, filtered by type, genre, year, release status and platform.</td>
  </tr>
  <tr>
    <td><img src=".github/readme/watchlist.png" alt="Watchlist library as a poster grid with shelf tabs and counts"></td>
    <td><img src=".github/readme/for-you.png" alt="For you recommendations, each with a reason such as Directed by Christopher Nolan, behind 3 of your Top picks"></td>
  </tr>
  <tr>
    <td><b>Your library</b>: a paginated poster wall with shelf tabs, countdowns and one-tap Top picks.</td>
    <td><b>For you</b>: recommendations that name the director, actor, theme or title linking them to your library.</td>
  </tr>
</table>

<p align="center">
  <img src=".github/readme/phone-home.png" alt="Homepage on a phone" width="30%">
  &nbsp;
  <img src=".github/readme/phone-watchlist.png" alt="Library on a phone, two posters per row" width="30%">
  &nbsp;
  <img src=".github/readme/phone-title.png" alt="Title page on a phone" width="30%">
</p>

## How the recommendations work

The library lives in your browser. To build recommendations, the site sends the list of titles you've saved to its own server in a request body. It is used for that answer and never stored.

1. **Weighting.** Top picks count most, then Watched, then Watching. Plan to watch counts least, as interest rather than proven taste.
2. **Reading the library.** For each saved title the engine reads its genres and genre combinations, themes (TMDB keywords, minus production tags such as "sequel"), lead and supporting cast, directors or series creators, and franchise.
3. **Only repeated patterns count.** A person or theme becomes a preference only when it appears in more than one title. One film never makes someone a "favourite actor", and plans alone never qualify.
4. **Candidates.** Picks come from TMDB's recommendations for your titles and from the filmographies of the people you keep returning to. They are scored on all of those signals at once, then spread out so one actor, genre or franchise can't fill a row.
5. **Reasons.** Every pick says why it is there, using the real name: *"Directed by Christopher Nolan, behind 3 of your Top picks"*, *"Starring Cillian Murphy, who's in 2 of your Top picks"*. Titles you've already saved are never suggested back.

The scoring is pure, deterministic code with unit tests ([`src/lib/public/taste.ts`](src/lib/public/taste.ts)). It uses no AI service.

## Tech stack

| Area | Choice |
|---|---|
| Framework | [Next.js 16](https://nextjs.org) (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 4 with a hand-written design system ([`DESIGN.md`](DESIGN.md)); Saira and Michroma, self-hosted via Fontsource |
| Data | PostgreSQL 15+ through [postgres.js](https://github.com/porsager/postgres); [zod](https://zod.dev) validates every external response |
| Sources | [TMDB](https://www.themoviedb.org) for titles and dates, JustWatch (via TMDB) for streaming offers, [Streaming Availability API by Movie of the Night](https://www.movieofthenight.com/about/api) for scheduled platform arrivals |
| Hosting | Vercel (ISR for the India homepage and platforms, CDN caching for title pages), Neon PostgreSQL |
| Tests | Node's test runner via `tsx`, with fixtures instead of live services |

## Running it locally

**You need** Node.js 22, PostgreSQL 15 or later, and a free [TMDB API read access token](https://www.themoviedb.org/settings/api).

```bash
git clone https://github.com/Soul-Ninja/nextdrop.git
cd nextdrop
npm install
```

Create `.env.local` in the project root:

| Variable | Needed for | Notes |
|---|---|---|
| `TMDB_READ_ACCESS_TOKEN` | Everything | TMDB "API Read Access Token" (v4) |
| `READER_DATABASE_URL` | Public pages | A read-only role on the public views |
| `DATABASE_URL` | Migrations, ingestion, review | An owner/writer role |
| `MOTN_API_KEY` | Optional | Scheduled platform arrivals; without it OTT pages use TMDB digital dates |
| `SITE_ORIGIN` | Optional | e.g. `https://example.com`; enables canonical URLs, the sitemap and indexing |

Apply the database migrations in order to an empty database:

```bash
for n in 001_foundation 002_verification 003_public 004_seo 005_claim_restaging 006_public_tmdb; do
  psql "$DATABASE_URL" -f "migrations/$n.up.sql"
done
```

Each migration has a matching `.down.sql` to roll it back.

Then start the site:

```bash
npm run dev        # http://localhost:3000, redirects to your country, e.g. /in
```

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm test` | Unit and fixture tests (database tests skip without a test database) |
| `npm run lint` · `npm run typecheck` | ESLint and TypeScript checks |
| `npm run discover` | Finds upcoming India releases on TMDB and stages them as evidence for review (reads `.env.local`) |
| `npm run ingest` | Runs the enabled source adapters once and records outcomes |
| `npm run verify -- stage <id>` / `approve <id>` | Stages or approves one piece of evidence after review |

`ingest` and `verify` read their variables from the environment, so export them first, or run them through `node --env-file=.env.local --import tsx`.

## Project layout

```text
src/app/              Pages (per country under [region]/), API routes, sitemap, robots, share image
src/components/       UI: header, hero, countdowns, library, dropdown, recommendations
src/lib/sources/      TMDB, Movie of the Night and HTTP adapters, each validated with zod
src/lib/public/       Read models: feeds, release rules, caching, SEO, taste and recommendations
src/lib/ingestion/    Evidence runner and claim resolution
src/lib/verification/ Extraction and review staging
migrations/           Forward and rollback SQL
tests/                Unit, fixture and database tests
```

## Principles

The project follows a few non-negotiable rules ([`AGENTS.md`](AGENTS.md)):

- **Never invent a date, platform, source or availability claim.** Unknown is a valid answer.
- **Keep theatrical, paid digital and subscription streaming separate.**
- **Resolve conflicting sources by authority for that claim,** not by majority or recency. The one exception is a single source correcting itself: a newer reading of the same source page (for example TMDB's India dates for one film) replaces that page's older reading. Readings from different sources still conflict.
- **Zero login.** The watchlist stays on the visitor's device.

## License

The code is released under the [MIT License](LICENSE). It covers this project's code only: film and series data, images and artwork come from TMDB, JustWatch and Movie of the Night under their own terms, and belong to their respective owners.

## Credits

Data and images from [TMDB](https://www.themoviedb.org). Streaming availability from [JustWatch](https://www.justwatch.com). Upcoming streaming availability information provided by [Streaming Availability API by Movie of the Night](https://www.movieofthenight.com/about/api). Artwork © respective owners.

This product uses the TMDB API but is not endorsed or certified by TMDB.

---

<p align="center">
  Made by <a href="https://github.com/Soul-Ninja">Soul-Ninja</a> · If NextDrop helps you, a ⭐ on GitHub helps it grow.
</p>
