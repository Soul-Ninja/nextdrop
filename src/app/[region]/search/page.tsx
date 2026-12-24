import { ChevronDown, Search as SearchIcon, SlidersHorizontal } from "lucide-react";
import { ListHead, Pager, ResultGrid, linker } from "@/components/public/browse-parts";
import { browse, genreOptions, search } from "@/lib/public/browse";
import { calendarZone } from "@/lib/public/calendar";
import { countryNames } from "@/lib/public/domain";
import { services } from "@/lib/public/feeds";
import { browsing, ignoredInSearch, parseFilters } from "@/lib/public/filters";
import { regionCode } from "@/lib/public/region";
import { todayIn } from "@/lib/public/release";
import { publicMetadata } from "@/lib/public/seo";

type Props = {params: Promise<{region: string}>; searchParams: Promise<Record<string, string | string[] | undefined>>};

export async function generateMetadata({params}: Props) {
  const {region} = await params;
  regionCode(region);
  return publicMetadata(`/${region}/search`, "Search", "Search movies, series and people, or browse by platform, genre and year.", false);
}

export default async function SearchPage({params, searchParams}: Props) {
  const {region} = await params;
  const code = regionCode(region);
  const country = countryNames.of(code) ?? code;
  const today = todayIn(calendarZone(code));
  const f = parseFilters(await searchParams, Number(today.slice(0, 4)));
  const [lists, streamers] = await Promise.all([genreOptions().catch(() => null), services(code).catch(() => [])]);
  const provider = streamers.find(p => p.id === f.provider) ? f.provider : null;
  const filters = {...f, provider};
  const genres = filters.type === "tv" ? lists?.tv ?? [] : [...(lists?.movie ?? []),
    ...(filters.type === "all" ? (lists?.tv ?? []).filter(g => !lists?.movie.some(m => m.id === g.id)) : [])];
  const mode = filters.q ? "search" : browsing(filters) ? "browse" : "idle";
  const found = mode === "search" ? await search(filters, today).catch(() => null)
    : mode === "browse" ? await browse(filters, code, today).catch(() => null) : undefined;
  const ignored = mode === "search" ? ignoredInSearch(filters) : [];
  const link = linker(`/${region}/search`, {q: filters.q, type: filters.type === "all" ? null : filters.type, genre: filters.genre, year: filters.year,
    provider, release: filters.release === "any" ? null : filters.release, status: filters.status === "any" ? null : filters.status});
  const active = [filters.type !== "all", filters.genre, filters.year, filters.status !== "any", filters.release !== "any", provider].filter(Boolean).length;
  const years = Array.from({length: 60}, (_, i) => Number(today.slice(0, 4)) + 2 - i);
  return <main id="main" className="site-frame inner-page list-page">
    <ListHead title="Search">
      <form method="get" action={`/${region}/search`} className="search-form" role="search">
        <label className="search-control search-main">
          <span className="sr-only">Search movies, series and people</span>
          <SearchIcon aria-hidden="true"/>
          <input name="q" type="search" maxLength={100} defaultValue={filters.q} placeholder="Title or name" className="control w-full" autoComplete="off"/>
        </label>
        <input type="checkbox" id="search-more" className="search-toggle sr-only" defaultChecked={active > 0} aria-label="Show search filters"/>
        <label htmlFor="search-more" className="search-more" aria-hidden="true">
          <SlidersHorizontal aria-hidden="true" size={16}/>Filters{active > 0 && <b>{active}</b>}<ChevronDown aria-hidden="true" size={16} className="search-more-chev"/>
        </label>
        <div className="search-filters">
          <label><span className="filter-label">Type</span>
            <select name="type" defaultValue={filters.type} className="control">
              <option value="all">Everything</option><option value="movie">Movies</option><option value="tv">Series</option><option value="person">People</option>
            </select></label>
          <label><span className="filter-label">Genre</span>
            <select name="genre" defaultValue={filters.genre ?? ""} className="control">
              <option value="">Any genre</option>{genres.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select></label>
          <label><span className="filter-label">Year</span>
            <select name="year" defaultValue={filters.year ?? ""} className="control">
              <option value="">Any year</option>{years.map(y => <option key={y} value={y}>{y}</option>)}
            </select></label>
          <label><span className="filter-label">Status</span>
            <select name="status" defaultValue={filters.status} className="control">
              <option value="any">Any</option><option value="upcoming">Upcoming</option><option value="released">Released</option>
            </select></label>
          <label><span className="filter-label">Release in {country}</span>
            <select name="release" defaultValue={filters.release} className="control">
              <option value="any">Any</option><option value="theatrical">In cinemas</option><option value="digital">Digital (OTT)</option>
            </select></label>
          <label><span className="filter-label">Streaming on</span>
            <select name="provider" defaultValue={provider ?? ""} className="control">
              <option value="">Any platform</option>{streamers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></label>
          <button type="submit" className="pill pill-red search-submit">Search</button>
        </div>
      </form>
    </ListHead>
    {ignored.length > 0 && <p className="detail-muted list-warning" role="status">
      TMDB search cannot filter by {ignored.join(" or ")}. Clear the search box to browse with {ignored.length > 1 ? "those filters" : "that filter"}.</p>}
    {mode === "idle" ? <p className="detail-empty">Type a title or a name, or pick filters and press Search to browse.</p>
      : !found ? <p className="detail-empty">Results could not be loaded from TMDB. Try again in a moment.</p>
      : <>
        <p className="list-count" role="status">{found.items.length
          ? mode === "search" ? `${found.total.toLocaleString("en-IN")} TMDB matches for “${filters.q}”${found.items.length < 20 && found.pages > 1 ? " · this page narrowed by your filters" : ""}`
            : `${found.total.toLocaleString("en-IN")} titles match`
          : mode === "search" ? `No results for “${filters.q}” on this page${filters.genre || filters.year || filters.status !== "any" ? " with these filters" : ""}.` : "No titles match these filters."}</p>
        {found.items.length > 0 && <ResultGrid items={found.items} slug={region}/>}
        <Pager page={filters.page} pages={found.pages} href={p => link({page: p})}/>
      </>}
  </main>;
}
