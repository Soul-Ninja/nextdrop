import Link from "next/link";
import { z } from "zod";
import { Hero } from "@/components/public/hero";
import { DigitalStrip, Head, MonthRow, PlatformTiles, RecentRow, TrendingRow } from "@/components/public/sections";
import { UpdateList, WeekStrip } from "@/components/public/radar-parts";
import { WatchlistPreview } from "@/components/public/follow";
import { arrivalCards, digital, posters, recent, services, theatreList, trending } from "@/lib/public/feeds";
import { calendarZone, week } from "@/lib/public/calendar";
import { todayIn } from "@/lib/public/release";
import { regionCode } from "@/lib/public/region";
import { upcoming } from "@/lib/public/upcoming";
import { releases, updates, regionalSeo } from "@/lib/public/read";
import { countryNames } from "@/lib/public/domain";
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
  const offset = (value: unknown) => z.string().regex(/^\d{1,7}$/).transform(Number).safeParse(value).data ?? 0;
  const range = week(region);
  const zone = calendarZone(region);
  const today = todayIn(zone);
  const country = countryNames.of(region) ?? region;
  const [featured,board,news,catalog,hot,cinema,dated,fresh,streamers,arriving] = await Promise.all([
    upcoming(region,range.from).catch(()=>[]),
    releases({region,limit:40,cursor:0},range).catch(()=>null),
    updates({region,limit:6,cursor:0}).catch(()=>null),
    regionalSeo(region,offset(filters.movies)).catch(()=>null),
    trending().catch(()=>[]),
    theatreList(region,today,"soon",null).catch(()=>[]),
    digital(region,today).catch(()=>[]),
    recent(region,today).catch(()=>[]),
    services(region).catch(()=>[]),
    arrivalCards(region,today,10).catch(()=>[]),
  ]);
  // Named-platform arrivals lead when Movie of the Night has them; otherwise TMDB's unnamed digital dates.
  const stream = arriving.length ? arriving : dated;
  const art = await posters([...(board?.items ?? []), ...(news?.items ?? [])].flatMap(row => row.tmdb_id ? [Number(row.tmdb_id)] : []));
  const windowLabel = [range.from,range.to].map(date=>new Intl.DateTimeFormat("en",{
    timeZone:"UTC",day:"numeric",month:"short",year:"numeric",
  }).format(new Date(date))).join(" – ");

  return <main id="main" className="site-frame radar-layout">
    <Hero key={region} films={featured.slice(0,6)} today={today} zone={zone} region={region} windowLabel={windowLabel}/>
    {hot.length > 0 && <section className="home-section" aria-labelledby="trending">
      <Head id="trending" title="Trending now" note="Most-watched movies and series on TMDB today, worldwide." link={{href: `/${slug}/trending`, label: "View all"}}/>
      <TrendingRow items={hot} slug={slug}/>
    </section>}
    {Boolean(board?.items.length) && <section className="home-section" aria-labelledby="weekly">
      <Head id="weekly" title="This week" note={`Releases in ${country} from the NextDrop record, ${windowLabel}. Reported means a listing without official confirmation.`}/>
      <WeekStrip rows={board!.items} posters={art} slug={slug} from={range.from} today={today}/>
    </section>}
    {cinema.length > 0 && <section className="home-section" aria-labelledby="theatres">
      <Head id="theatres" title="Coming to theatres" note={`Cinema dates listed on TMDB for ${country}, by month. Not verified.`} link={{href: `/${slug}/theatres`, label: "View all"}}/>
      <MonthRow rows={cinema} slug={slug} today={today} zone={zone}/>
    </section>}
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
    <section className="home-section home-watch" aria-labelledby="following-preview">
      <Head id="following-preview" title="Your watchlist" link={{href: `/${slug}/watchlist`, label: "Open"}}/>
      <WatchlistPreview region={region} zone={zone} today={today}/>
    </section>
    {fresh.length > 0 && <section className="home-section" aria-labelledby="recent">
      <Head id="recent" title="Recently released" note={`Released in ${country} in the last five weeks, with where each one streams now.`}/>
      <RecentRow rows={fresh} slug={slug} country={country}/>
    </section>}
    {Boolean(news?.items.length) && <section className="home-section" aria-labelledby="updates">
      <Head id="updates" title="Latest updates" note="The newest changes to release records, with their status."/>
      <UpdateList rows={news!.items} posters={art} slug={slug}/>
    </section>}
    {streamers.length > 0 && <section className="home-section" aria-labelledby="platforms">
      <Head id="platforms" title="Explore by platform" note={`Streaming services available in ${country}, from JustWatch via TMDB.`} link={{href: `/${slug}/platforms`, label: "All platforms"}}/>
      <PlatformTiles items={streamers.slice(0, 12)} slug={slug}/>
    </section>}
    {Boolean(catalog?.items.length) && <section className="home-section" aria-labelledby="movies">
      <Head id="movies" title="Confirmed release dates" note={`Movies with an officially confirmed date in ${country}.`}/>
      <ul className="confirmed-list">
        {catalog!.items.map(movie=><li key={movie.id}><Link href={`/${slug}/titles/${movie.id}`}>{movie.title}</Link>
          {movie.release_year && <span>{movie.release_year}</span>}</li>)}
      </ul>
      {catalog?.nextCursor && <Link className="home-link" href={`/${slug}?movies=${catalog.nextCursor}#movies`}>More movies</Link>}
    </section>}
  </main>;
}
