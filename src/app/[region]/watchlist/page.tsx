import Link from "next/link";
import { regionCode } from "@/lib/public/region";
import { Bookmark } from "lucide-react";
import { Watchlist } from "@/components/public/watchlist";
import { countryNames } from "@/lib/public/domain";

export const metadata = {title:"Watchlist",robots:{index:false,follow:false}};

export default async function WatchlistPage({params}:{params:Promise<{region:string}>}) {
  const {region} = await params;
  const code = regionCode(region);
  return <main id="main" className="site-frame inner-page">
    <Link href={"/"+region} className="page-back underline">Back to radar</Link>
    <div className="inner-hero my-6">
      <h1 className="summary text-5xl md:text-7xl">Watchlist</h1>
      <p className="mt-4 text-muted-foreground">Saved on this device for {countryNames.of(code)}.</p>
    </div>
    <section className="console-panel" aria-labelledby="saved-movies">
      <div className="console-header"><h2 id="saved-movies" className="console-heading"><Bookmark aria-hidden="true"/>Saved movies</h2></div>
      <Watchlist region={code}/>
    </section>
  </main>;
}
