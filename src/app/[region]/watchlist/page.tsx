import Link from "next/link";
import { Watchlist } from "@/components/public/watchlist";
import { countryNames } from "@/lib/public/domain";

export const metadata = {title:"Watchlist",robots:{index:false,follow:false}};

export default async function WatchlistPage({params}:{params:Promise<{region:string}>}) {
  const {region} = await params;
  return <main id="main" className="mx-auto min-h-[65vh] max-w-6xl px-5 py-12 md:px-9">
    <Link href={"/"+region} className="text-sm text-muted-foreground underline">Back to radar</Link>
    <h1 className="summary mt-5 text-5xl">Watchlist</h1>
    <p className="my-6 text-muted-foreground">Saved on this device for {countryNames.of(region.toUpperCase())}.</p>
    <Watchlist region={region.toUpperCase()}/>
  </main>;
}
