import Link from "next/link";
import { ArrowUpRight, Star } from "lucide-react";
import { PrimaryNav } from "./nav";
import { HeaderSearch, RegionPicker } from "./header-tools";
import { countryCodes } from "@/lib/domain/countries";
import { countryNames } from "@/lib/public/domain";
import { services } from "@/lib/public/feeds";

// Mark: a release dropping onto its date line. Same drawing as app/icon.svg.
function Mark() {
  return <svg viewBox="0 0 32 32" aria-hidden="true" className="brand-mark">
    <rect width="32" height="32" rx="8" fill="var(--ink)"/>
    <path d="M8 8.5h4.2L16 15l3.8-6.5H24L16 21.5z" fill="var(--red)"/>
    <rect x="8" y="23.5" width="16" height="2.5" fill="var(--red)"/>
  </svg>;
}

export function Header({region}: {region:string}) {
  const root = "/" + region.toLowerCase();
  return <header className="site-header">
    <div className="site-frame header-grid">
      <Link prefetch={false} href={root} className="site-brand">
        <Mark/>NextDrop
      </Link>
      <PrimaryNav root={root}/>
      <HeaderSearch root={root}/>
      <RegionPicker region={region} countries={countryCodes.map(id => ({id, name: countryNames.of(id) ?? id}))}/>
    </div>
  </header>;
}

// GitHub's mark, drawn inline (lucide no longer ships brand icons).
function GitHubMark() {
  return <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true" fill="currentColor">
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/>
  </svg>;
}

// Footer: what the site covers, by section, genre and platform, a sister-project credit, then sources and the TMDB notice.
// Genre links open upcoming movies of that genre in search (TMDB movie genre ids).
const GENRES = [[28, "Action"], [35, "Comedy"], [18, "Drama"], [53, "Thriller"], [27, "Horror"], [10749, "Romance"]] as const;

export async function Footer({region}: {region: string}) {
  const root = "/" + region.toLowerCase();
  const country = countryNames.of(region) ?? region;
  const streamers = await services(region).catch(() => []);
  const columns: [string, [string, string][]][] = [
    ["Release radar", [["This week", root + "#weekly"], ["Coming to theatres", root + "/theatres"], ["OTT releases", root + "/ott"],
      ["Trending", root + "/trending"], ["Search", root + "/search"], ["Your watchlist", root + "/watchlist"]]],
    ["Genres", GENRES.map(([id, name]) => [name, `${root}/search?type=movie&genre=${id}&status=upcoming`] as [string, string])],
    ["Platforms", [...streamers.slice(0, 5).map(p => [p.name, `${root}/platforms/${p.id}`] as [string, string]), ["All platforms", root + "/platforms"]]],
  ];
  return <footer className="site-footer">
    <div className="site-frame foot-grid">
      <div className="foot-brand">
        <Link prefetch={false} href={root} className="site-brand"><Mark/>NextDrop</Link>
        <p>Release dates for {country}, from cinemas to streaming, counted down in your own time zone. Listings refresh every few hours.</p>
        <a className="foot-star" href="https://github.com/Soul-Ninja/nextdrop" target="_blank" rel="noopener noreferrer">
          <GitHubMark/>Star on GitHub<Star size={15} aria-hidden="true"/><span className="sr-only"> (opens in a new tab)</span></a>
        <p className="foot-maker">From the maker of <a href="https://nextsaga.vercel.app" target="_blank" rel="noopener">Nextsaga<ArrowUpRight size={13} aria-hidden="true"/><span className="sr-only"> (opens in a new tab)</span></a>, anime release dates in your time zone.</p>
      </div>
      {columns.map(([title, links]) => <nav key={title} className="foot-col" aria-label={title}>
        <h2>{title}</h2>
        <ul>{links.map(([label, href]) => <li key={href}><Link prefetch={false} href={href}>{label}</Link></li>)}</ul>
      </nav>)}
    </div>
    <div className="site-frame foot-base">
      <p>© {new Date().getFullYear()} NextDrop · No accounts, your watchlist stays on this device. <Link prefetch={false} href={root + "/privacy"}>Privacy</Link></p>
      <p className="foot-credit">Data and images from <a href="https://www.themoviedb.org/">TMDB</a> · Streaming from <a href="https://www.justwatch.com/">JustWatch</a>
        {" "}· Upcoming streaming information provided by <a href="https://www.movieofthenight.com/about/api">Streaming Availability API by Movie of the Night</a>.
        {" "}This product uses the TMDB API but is not endorsed or certified by TMDB. Artwork © respective owners.</p>
    </div>
  </footer>;
}
