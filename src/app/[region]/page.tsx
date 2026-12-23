import { Hero } from "@/components/public/hero";
import { DigitalStrip, Head, PlatformTiles, RecentRow, Schedule, TrendingRow } from "@/components/public/sections";
import { WatchlistPreview } from "@/components/public/follow";
import { arrivalCards, digital, recent, services, theatres, trending } from "@/lib/public/feeds";
import { calendarZone } from "@/lib/public/calendar";
import { todayIn } from "@/lib/public/release";
import { regionCode } from "@/lib/public/region";
import { upcoming } from "@/lib/public/upcoming";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, CalendarDays, Radio, Search } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { ReleaseRow } from "@/components/public/releases";
import { releases, updates, platforms, titles, regionalSeo } from "@/lib/public/read";
import { countryNames, releaseDate, statusLabel, typeLabel } from "@/lib/public/domain";
import { week } from "@/lib/public/calendar";
import { publicMetadata, radarPath, indexedRegion } from "@/lib/public/seo";

type Props = {params: Promise<{region:string}>; searchParams: Promise<Record<string,string|string[]|undefined>>};
export async function generateMetadata({params,searchParams}:Props) {
  const region = regionCode((await params).region);
  const country = countryNames.of(region);
  const filtered = Object.values(await searchParams).some(Boolean);
  const catalog = filtered ? null : await regionalSeo(region,0).catch(()=>null);
  return publicMetadata(radarPath(region),`${country} release radar`,
    `Browse movie release timelines for ${country}, with theatrical, digital and subscription updates and supporting evidence.`,
    !filtered && (indexedRegion(region) || Boolean(catalog?.eligible)));
}

export default async function Radar({params,searchParams}:Props) {
  const {region:slug} = await params;
  const region = regionCode(slug);
  const filters = await searchParams;
  const provider = z.uuid().safeParse(filters.provider).data;
  const term = z.string().trim().max(100).safeParse(filters.q).data ?? "";
  const offset = (value: unknown) => z.string().regex(/^\d{1,7}$/).transform(Number).safeParse(value).data ?? 0;
  const range = week(region);
  const q = {region,limit:12,cursor:offset(filters.cursor)};
  const zone = calendarZone(region);
  const today = todayIn(zone);
  const country = countryNames.of(region) ?? region;
  const [featured,board,news,options,found,catalog,hot,cinema,dated,fresh,streamers,arriving] = await Promise.all([
    upcoming(region,range.from).catch(()=>[]),
    releases(q,{...range,provider}).catch(()=>null),
    updates({region,limit:8,cursor:offset(filters.updates)}).catch(()=>null),
    platforms(region).catch(()=>[]),
    term ? titles({region,limit:12,cursor:offset(filters.search)},term).catch(()=>null) : null,
    regionalSeo(region,offset(filters.movies)).catch(()=>null),
    trending().catch(()=>[]),
    theatres(region,today).catch(()=>[]),
    digital(region,today).catch(()=>[]),
    recent(region,today).catch(()=>[]),
    services(region).catch(()=>[]),
    arrivalCards(region,today,10).catch(()=>[]),
  ]);
  // Named-platform arrivals lead when Movie of the Night has them; otherwise TMDB's unnamed digital dates.
  const stream = arriving.length ? arriving : dated;
  const windowLabel = [range.from,range.to].map(date=>new Intl.DateTimeFormat("en",{
    timeZone:"UTC",day:"numeric",month:"short",year:"numeric",
  }).format(new Date(date))).join(" – ");
  function link(key:string,value:string,anchor = "") {
    const query = new URLSearchParams();
    for (const [k,v] of Object.entries(filters)) if (typeof v === "string") query.set(k,v);
    query.set(key,value);
    return `/${slug}?${query}${anchor}`;
  }

  // Without the release database the verified panels are empty, so TMDB discovery carries the page when it loads.
  const verified = board !== null || news !== null || !(featured.length || hot.length);

  return <main id="main" className="site-frame radar-layout">
    <Hero key={region} films={featured.slice(0,6)} today={today} zone={zone} region={region} windowLabel={windowLabel}/>
    {hot.length > 0 && <section className="home-section" aria-labelledby="trending">
      <Head id="trending" title="Trending now" note="Most-watched movies and series on TMDB today, worldwide." link={{href: `/${slug}/trending`, label: "View all"}}/>
      <TrendingRow items={hot} slug={slug}/>
    </section>}
    <div className="home-split">
      {cinema.length > 0 && <section className="home-section home-panel" aria-labelledby="theatres">
        <Head id="theatres" title="Coming to theatres" note={`Cinema dates listed on TMDB for ${country}. Not verified.`} link={{href: `/${slug}/theatres`, label: "View all"}}/>
        <Schedule rows={cinema} slug={slug} today={today} zone={zone}/>
      </section>}
      <section className="home-section home-panel home-watch" aria-labelledby="following-preview">
        <Head id="following-preview" title="Your watchlist" link={{href: `/${slug}/watchlist`, label: "Open"}}/>
        <WatchlistPreview region={region} zone={zone} today={today}/>
      </section>
    </div>
    {(stream.length > 0 || streamers.length > 0) && <section className="home-section" aria-labelledby="ott">
      <Head id="ott" title="Coming to OTT" note={arriving.length ? `Titles scheduled to join a streaming service in ${country}, from Movie of the Night. Listed, not verified.`
        : `Digital release dates listed on TMDB for ${country}. A platform is named only when a source names it.`} link={{href: `/${slug}/ott`, label: "View all"}}/>
      {streamers.length > 0 && <nav className="ott-filter" aria-label="Browse a streaming platform">
        {streamers.slice(0, 10).map(p => <Link key={p.id} href={`/${slug}/platforms/${p.id}`} className="ott-chip">{p.name}</Link>)}
        <Link href={`/${slug}/platforms`} className="ott-chip ott-all">All platforms</Link>
      </nav>}
      {stream.length > 0 ? <DigitalStrip rows={stream} slug={slug} today={today} zone={zone}/>
        : <p className="home-note">No upcoming digital dates listed for {country} right now.</p>}
    </section>}
    {fresh.length > 0 && <section className="home-section" aria-labelledby="recent">
      <Head id="recent" title="Recently released" note={`Released in ${country} in the last five weeks, with where each one streams now.`}/>
      <RecentRow rows={fresh} slug={slug} country={country}/>
    </section>}
    {streamers.length > 0 && <section className="home-section" aria-labelledby="platforms">
      <Head id="platforms" title="Explore by platform" note={`Streaming services available in ${country}, from JustWatch via TMDB.`} link={{href: `/${slug}/platforms`, label: "All platforms"}}/>
      <PlatformTiles items={streamers.slice(0, 12)} slug={slug}/>
    </section>}
    {verified && <section className="filter-deck" aria-label="Radar filters">
      <form method="get" action={radarPath(region)}>
        <FieldGroup className="filter-grid">
          <Field className="min-w-0">
            <FieldLabel className="sr-only" htmlFor="q">Find a movie</FieldLabel>
            <div className="search-control">
              <Search aria-hidden="true" size={17}/>
              <input id="q" name="q" type="search" maxLength={100} defaultValue={term} placeholder="Search movies" className="control w-full"/>
            </div>
          </Field>
          <Field className="min-w-0">
            <FieldLabel className="sr-only" htmlFor="provider">Platform</FieldLabel>
            <select id="provider" name="provider" defaultValue={provider ?? ""} className="control w-full">
              <option value="">All platforms</option>
              {options.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </Field>
          <Button type="submit" className="deck-submit" aria-label="Apply filters"><span>Apply<span className="filter-word"> filters</span></span> <ArrowRight data-icon="inline-end" aria-hidden="true"/></Button>
        </FieldGroup>
      </form>
    </section>}
    {term && <section className="console-panel" aria-labelledby="results">
      <h2 id="results" className="console-heading">Movie results</h2>
      {!found ? <p role="status">Movie search is temporarily unavailable.</p> : found.items.length
        ? <ul className="mt-3">{found.items.map(movie=><li key={movie.id} className="border-b border-border py-3">
          <Link className="underline" href={`/${slug}/titles/${movie.id}`}>{movie.title}</Link>
          {movie.release_year && <span className="ml-3 text-sm text-muted-foreground">{movie.release_year}</span>}
        </li>)}</ul> : <p className="mt-3 text-muted-foreground">No published movies match this search.</p>}
      {found?.nextCursor && <Link className="mt-4 inline-block underline" href={link("search",found.nextCursor,"#results")}>More movie results</Link>}
    </section>}
    {verified && <div className="radar-columns">
      <section className="console-panel console-week" aria-labelledby="weekly">
        <div className="console-header">
          <h2 id="weekly" className="console-heading"><CalendarDays aria-hidden="true"/> This week</h2>
          <span className="date-window">{windowLabel}</span>
        </div>
        {board?.items.length ? <ul>{board.items.map(row=><ReleaseRow key={row.id} row={row} linked/>)}</ul> :
          <Empty className="items-start text-left">
            <EmptyHeader className="items-start"><EmptyTitle>{board ? "No published releases this week" : "Release data is unavailable"}</EmptyTitle>
              <EmptyDescription>{board ? "Browse the latest updates or change the platform filter." : "Try again later."}</EmptyDescription>
            </EmptyHeader>
          </Empty>}
        {board?.nextCursor && <Link className="mt-4 inline-block underline" href={link("cursor",board.nextCursor,"#weekly")}>More releases</Link>}
      </section>
      <section className="console-panel console-updates" aria-labelledby="updates">
        <div className="console-header"><h2 id="updates" className="console-heading"><Radio aria-hidden="true"/> Latest updates</h2></div>
        {news?.items.length ? <ul className="update-list">{news.items.map(row=><li key={row.update_id} className="update-row">
          <Link href={`/${slug}/titles/${row.title_id}`} className="flex items-center justify-between gap-3 font-medium hover:text-primary">
            {row.title}<ArrowUpRight className="size-4 shrink-0" aria-hidden="true"/></Link>
          <p className="mt-1 text-sm text-muted-foreground">{typeLabel[row.release_type]} · {statusLabel[row.status]} · {releaseDate(row)}</p>
          <p className="mt-1 text-xs text-muted-foreground">Updated {new Date(row.updated_at).toISOString().slice(0,10)} UTC</p>
        </li>)}</ul> : <p className="mt-5 text-muted-foreground">{news ? "No published updates." : "Updates are unavailable."}</p>}
        {news?.nextCursor && <Link className="mt-4 inline-block underline" href={link("updates",news.nextCursor,"#updates")}>Older updates</Link>}
      </section>
    </div>}
    {Boolean(catalog?.items.length) && <section className="console-panel" aria-labelledby="movies">
      <h2 id="movies" className="console-heading">Movies with confirmed release dates</h2>
      <ul className="mt-3 grid gap-x-8 sm:grid-cols-2">
        {catalog?.items.map(movie=><li key={movie.id} className="border-b border-border py-3">
          <Link className="underline hover:text-primary" href={`/${slug}/titles/${movie.id}`}>{movie.title}</Link>
          {movie.release_year && <span className="ml-3 text-sm text-muted-foreground">{movie.release_year}</span>}
        </li>)}
      </ul>
      {catalog?.nextCursor && <Link className="mt-4 inline-block underline" href={link("movies",catalog.nextCursor,"#movies")}>More movies</Link>}
    </section>}
  </main>;
}
