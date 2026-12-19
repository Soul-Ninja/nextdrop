import Link from "next/link";
import { Bookmark, Globe2 } from "lucide-react";
import { countryCodes } from "@/lib/domain/countries";
import { countryNames } from "@/lib/public/domain";
import { chooseRegion } from "@/app/region-actions";

export function Header({region}: {region:string}) {
  const root = "/" + region.toLowerCase();
  return <header className="site-header">
    <div className="site-frame header-grid">
      <Link href={root} className="site-brand">
        {/* Mark: a release dropping onto its date line. Same drawing as app/icon.svg. */}
        <svg viewBox="0 0 32 32" aria-hidden="true" className="brand-mark">
          <rect width="32" height="32" rx="8" fill="var(--ink)"/>
          <path d="M8 8.5h4.2L16 15l3.8-6.5H24L16 21.5z" fill="var(--red-hi)"/>
          <rect x="8" y="23.5" width="16" height="2.5" fill="var(--red-hi)"/>
        </svg>NextDrop
      </Link>
      <nav aria-label="Primary" className="primary-nav">
        <Link href={root}>Release radar</Link>
        <Link href={root+"#updates"}>Latest updates</Link>
        <Link href={root+"/watchlist"} className="inline-flex items-center gap-1.5"><Bookmark aria-hidden="true" size={15}/>Watchlist</Link>
      </nav>
      <form action={chooseRegion} className="region-form">
        <Globe2 aria-hidden="true" className="region-globe"/>
        <select aria-label="Country" name="region" defaultValue={region} className="region-select">
          {countryCodes.map(id=><option key={id} value={id}>{countryNames.of(id)}</option>)}
        </select>
        <button type="submit" className="pill pill-line pill-sm">Apply</button>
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
