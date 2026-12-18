import Link from "next/link";
import { Bookmark, Globe2, ChevronsRight } from "lucide-react";
import { countryCodes } from "@/lib/domain/countries";
import { countryNames } from "@/lib/public/domain";
import { chooseRegion } from "@/app/region-actions";
import { Button } from "@/components/ui/button";

export function Header({region}: {region:string}) {
  const root = "/" + region.toLowerCase();
  return <header className="site-header">
    <div className="site-frame header-grid">
      <Link href={root} className="site-brand flex items-center gap-2.5 text-xl font-bold tracking-tight">
        <ChevronsRight strokeWidth={3.5} size={34} aria-hidden="true"/>NextDrop
      </Link>
      <nav aria-label="Primary" className="primary-nav">
        <Link href={root}>Release radar</Link>
        <Link href={root+"#updates"}>Latest updates</Link>
        <Link href={root+"/watchlist"} className="inline-flex items-center gap-1.5"><Bookmark aria-hidden="true" size={15}/>Watchlist</Link>
      </nav>
      <form action={chooseRegion} className="region-form">
        <Globe2 aria-hidden="true" className="hidden size-4 text-white sm:block"/>
        <select aria-label="Country" name="region" defaultValue={region} className="control w-25 text-sm sm:w-35">
          {countryCodes.map(id=><option key={id} value={id}>{countryNames.of(id)}</option>)}
        </select>
        <Button type="submit" variant="outline" size="sm">Apply</Button>
      </form>
    </div>
  </header>;
}

export function Footer() {
  return <footer className="site-footer">
    <div className="site-frame py-7 text-sm text-muted-foreground">
      This product uses the TMDB API but is not endorsed or certified by TMDB.
      {" "}Provider data via <a className="underline" href="https://www.justwatch.com/">JustWatch</a>.
    </div>
  </footer>;
}
