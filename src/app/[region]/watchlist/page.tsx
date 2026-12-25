import Link from "next/link";
import { regionCode } from "@/lib/public/region";
import { Bookmark, Library, Sparkles } from "lucide-react";
import { Watchlist } from "@/components/public/watchlist";
import { FollowedList } from "@/components/public/follow";
import { Recommendations } from "@/components/public/recommend";
import { calendarZone } from "@/lib/public/calendar";
import { todayIn } from "@/lib/public/release";
import { countryNames } from "@/lib/public/domain";

// Served from the cache and rebuilt in the background at most this often, so traffic spikes never hit TMDB or the database per visit.
export const revalidate = 86400;

export const metadata = {title:"Watchlist",robots:{index:false,follow:false}};

export default async function WatchlistPage({params}:{params:Promise<{region:string}>}) {
  const {region} = await params;
  const code = regionCode(region);
  return <main id="main" className="site-frame inner-page">
    <Link prefetch={false} href={"/"+region} className="page-back underline">Back to discover</Link>
    <div className="inner-hero my-6">
      <h1 className="summary text-5xl md:text-7xl">Watchlist</h1>
      <p className="mt-4 text-muted-foreground">Your library for {countryNames.of(code)}: what you plan to watch, are watching, have watched and love. Saved on this device only.</p>
    </div>
    <section className="console-panel mb-6" aria-labelledby="following">
      <div className="console-header"><h2 id="following" className="console-heading"><Library aria-hidden="true"/>Your library</h2></div>
      <FollowedList region={code} zone={calendarZone(code)} today={todayIn(calendarZone(code))}/>
    </section>
    <section id="for-you-all" className="console-panel mb-6" aria-labelledby="for-you-heading">
      <div className="console-header"><h2 id="for-you-heading" className="console-heading"><Sparkles aria-hidden="true"/>For you</h2></div>
      <p className="rec-intro">Built from your library: Top picks count most, then what you&apos;ve watched, then what you&apos;re watching and plan to watch. Nothing you&apos;ve saved is suggested back.</p>
      <Recommendations region={code}/>
    </section>
    <section className="console-panel" aria-labelledby="saved-movies">
      <div className="console-header"><h2 id="saved-movies" className="console-heading"><Bookmark aria-hidden="true"/>Saved movies</h2></div>
      <Watchlist region={code}/>
    </section>
  </main>;
}
