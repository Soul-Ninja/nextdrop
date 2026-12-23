import Link from "next/link";
import { regionCode } from "@/lib/public/region";
import { Bookmark } from "lucide-react";
import { Watchlist } from "@/components/public/watchlist";
import { FollowedList } from "@/components/public/follow";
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
      <p className="mt-4 text-muted-foreground">Saved on this device for {countryNames.of(code)}.</p>
    </div>
    <section className="console-panel mb-6" aria-labelledby="following">
      <div className="console-header"><h2 id="following" className="console-heading"><Bookmark aria-hidden="true"/>Following</h2></div>
      <FollowedList region={code} zone={calendarZone(code)} today={todayIn(calendarZone(code))}/>
    </section>
    <section className="console-panel" aria-labelledby="saved-movies">
      <div className="console-header"><h2 id="saved-movies" className="console-heading"><Bookmark aria-hidden="true"/>Saved movies</h2></div>
      <Watchlist region={code}/>
    </section>
  </main>;
}
