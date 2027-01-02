import Link from "next/link";
import { Hero } from "@/components/public/hero";
import { DayWatch } from "@/components/public/day-watch";
import { DigitalStrip, Head, MonthRow, PlatformTiles, RecentRow, TrendingRow } from "@/components/public/sections";
import { UpdateList, WeekStrip } from "@/components/public/radar-parts";
import { WatchlistPreview } from "@/components/public/follow";
import { RecommendedRow } from "@/components/public/recommend";
import { arrivalCards, digital, posters, recent, services, theatreList, trending } from "@/lib/public/feeds";
import { calendarZone, week } from "@/lib/public/calendar";
import { todayIn } from "@/lib/public/release";
import { regionCode } from "@/lib/public/region";
import { upcoming } from "@/lib/public/upcoming";
import { releases, updates, regionalSeo } from "@/lib/public/read";
import { countryNames, movedOnTmdb, type Release } from "@/lib/public/domain";
import { publicMetadata, radarPath, indexedRegion } from "@/lib/public/seo";

type Props = {params: Promise<{region:string}>};
// Rendered per request and cached by Vercel's CDN for 15 minutes (next.config.ts), so traffic spikes never hit TMDB or
// the database per visit. Not ISR: each rebuild cost ~30 ISR write units, and a steadily visited page rebuilt 48 times a
// day would use up the free plan's 200K monthly writes. CDN caching writes nothing.
export const dynamic = "force-dynamic";

export async function generateMetadata({params}:Props) {
  const region = regionCode((await params).region);
  const country = countryNames.of(region);
  const catalog = await regionalSeo(region,0).catch(()=>null);
  return publicMetadata(radarPath(region),`${country} release radar`,
    `Browse movie release timelines for ${country}, with theatrical, digital and subscription updates and supporting evidence.`,
    indexedRegion(region) || Boolean(catalog?.eligible));
}

export default async function Radar({params}:Props) {
  const {region:slug} = await params;
  const region = regionCode(slug);
  const range = week(region);
  const zone = calendarZone(region);
  const today = todayIn(zone);
  const country = countryNames.of(region) ?? region;
  const [featured,board,news,catalog,hot,cinema,dated,fresh,streamers,arriving] = await Promise.all([
    upcoming(region,range.from).catch(()=>[]),
    releases({region,limit:40,cursor:0},range).catch(()=>null),
    updates({region,limit:6,cursor:0}).catch(()=>null),
    regionalSeo(region,0).catch(()=>null),
    trending().catch(()=>[]),
    theatreList(region,today,"soon",null).catch(()=>[]),
    digital(region,today).catch(()=>[]),
    recent(region,today).catch(()=>[]),
    services(region).catch(()=>[]),
    arrivalCards(region,today,10).catch(()=>[]),
  ]);
  // Named-platform arrivals lead when Movie of the Night has them; otherwise TMDB's unnamed digital dates.
  const stream = arriving.length ? arriving : dated;
  const tmdb = await posters([...(board?.items ?? []), ...(news?.items ?? [])].flatMap(row => row.tmdb_id ? [Number(row.tmdb_id)] : []));
  const art = tmdb.art;
  // Drop reviewed rows whose only source, TMDB, has since moved the date, so they never contradict the title page.
  const current = <T extends Release>(rows: T[] = []) => rows.filter(row => !movedOnTmdb(row, row.tmdb_id ? tmdb.dates.get(Number(row.tmdb_id)) : undefined));
  const thisWeek = current(board?.items);
  const latest = current(news?.items);
  const windowLabel = [range.from,range.to].map(date=>new Intl.DateTimeFormat("en-GB",{
    timeZone:"UTC",day:"numeric",month:"short",year:"numeric",
  }).format(new Date(date))).join(" – ");

  return <main id="main" className="site-frame radar-layout">
    <DayWatch today={today} zone={zone}/>
    <Hero key={region} films={featured.slice(0,6)} today={today} zone={zone} region={region} windowLabel={windowLabel}/>
    {hot.length > 0 && <section className="home-section" aria-labelledby="trending">
      <Head id="trending" title="Trending now" link={{href: `/${slug}/trending`, label: "View all"}}/>
      <TrendingRow items={hot} slug={slug}/>
    </section>}
    {thisWeek.length > 0 && <section className="home-section" aria-labelledby="weekly">
      <Head id="weekly" title="This week"/>
      <WeekStrip rows={thisWeek} posters={art} slug={slug} from={range.from} today={today}/>
    </section>}
    {cinema.length > 0 && <section className="home-section" aria-labelledby="theatres">
      <Head id="theatres" title="Coming to theatres" link={{href: `/${slug}/theatres`, label: "View all"}}/>
      <MonthRow rows={cinema} slug={slug} today={today} zone={zone}/>
    </section>}
    {(stream.length > 0 || streamers.length > 0) && <section className="home-section" aria-labelledby="ott">
      <Head id="ott" title="Coming to OTT" link={{href: `/${slug}/ott`, label: "View all"}}/>
      {streamers.length > 0 && <nav className="ott-filter" aria-label="Browse a streaming platform">
        {streamers.slice(0, 10).map(p => <Link prefetch={false} key={p.id} href={`/${slug}/platforms/${p.id}`} className="ott-chip">{p.name}</Link>)}
        <Link prefetch={false} href={`/${slug}/platforms`} className="ott-chip ott-all">All platforms</Link>
      </nav>}
      {stream.length > 0 ? <DigitalStrip rows={stream} slug={slug} today={today} zone={zone}/>
        : <p className="home-note">No upcoming digital dates listed for {country} right now.</p>}
    </section>}
    <section className="home-section home-watch" aria-labelledby="following-preview">
      <Head id="following-preview" title="Your watchlist" link={{href: `/${slug}/watchlist`, label: "Open"}}/>
      <WatchlistPreview region={region} zone={zone} today={today}/>
    </section>
    <RecommendedRow region={region}/>
    {fresh.length > 0 && <section className="home-section" aria-labelledby="recent">
      <Head id="recent" title="Recently released"/>
      <RecentRow rows={fresh} slug={slug} country={country}/>
    </section>}
    {latest.length > 0 && <section className="home-section" aria-labelledby="updates">
      <Head id="updates" title="Latest updates"/>
      <UpdateList rows={latest} posters={art} slug={slug} zone={zone}/>
    </section>}
    {streamers.length > 0 && <section className="home-section" aria-labelledby="platforms">
      <Head id="platforms" title="Explore by platform" link={{href: `/${slug}/platforms`, label: "All platforms"}}/>
      <PlatformTiles items={streamers.slice(0, 12)} slug={slug}/>
    </section>}
    {Boolean(catalog?.items.length) && <section className="home-section" aria-labelledby="movies">
      <Head id="movies" title="Confirmed release dates"/>
      <ul className="confirmed-list">
        {catalog!.items.map(movie=><li key={movie.id}><Link prefetch={false} href={`/${slug}/titles/${movie.id}`}>{movie.title}</Link>
          {movie.release_year && <span>{movie.release_year}</span>}</li>)}
      </ul>
    </section>}
  </main>;
}
