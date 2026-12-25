import { ChevronDown, Search as SearchIcon, SlidersHorizontal } from "lucide-react";
import { Dropdown } from "@/components/public/dropdown";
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
            <Dropdown name="type" label="Type" defaultValue={filters.type} options={[{value: "all", label: "Everything"}, {value: "movie", label: "Movies"},
              {value: "tv", label: "Series"}, {value: "person", label: "People"}]}/></label>
          <label><span className="filter-label">Genre</span>
            <Dropdown name="genre" label="Genre" defaultValue={String(filters.genre ?? "")}
              options={[{value: "", label: "Any genre"}, ...genres.map(g => ({value: String(g.id), label: g.name}))]}/></label>
          <label><span className="filter-label">Year</span>
            <Dropdown name="year" label="Year" defaultValue={String(filters.year ?? "")}
              options={[{value: "", label: "Any year"}, ...years.map(y => ({value: String(y), label: String(y)}))]}/></label>
          <label><span className="filter-label">Status</span>
            <Dropdown name="status" label="Status" defaultValue={filters.status} options={[{value: "any", label: "Any"}, {value: "upcoming", label: "Upcoming"},
              {value: "released", label: "Released"}]}/></label>
          <label><span className="filter-label">Release in {country}</span>
            <Dropdown name="release" label={`Release in ${country}`} defaultValue={filters.release} options={[{value: "any", label: "Any"},
              {value: "theatrical", label: "In cinemas"}, {value: "digital", label: "Digital (OTT)"}]}/></label>
          <label><span className="filter-label">Streaming on</span>
            <Dropdown name="provider" label="Streaming on" defaultValue={String(provider ?? "")} align="right"
              options={[{value: "", label: "Any platform"}, ...streamers.map(p => ({value: String(p.id), label: p.name}))]}/></label>
          <button type="submit" className="pill pill-red search-submit">Search</button>
        </div>
      </form>
    </ListHead>
    {ignored.length > 0 && <p className="detail-muted list-warning" role="status">
      Search cannot filter by {ignored.join(" or ")}. Clear the search box to browse with {ignored.length > 1 ? "those filters" : "that filter"}.</p>}
    {mode === "idle" ? <p className="detail-empty">Type a title or a name, or pick filters and press Search to browse.</p>
      : !found ? <p className="detail-empty">Results could not be loaded from TMDB. Try again in a moment.</p>
      : <>
        <p className="list-count" role="status">{found.items.length
          ? mode === "search" ? `${found.total.toLocaleString("en-IN")} matches for “${filters.q}”${found.items.length < 20 && found.pages > 1 ? " · this page narrowed by your filters" : ""}`
            : `${found.total.toLocaleString("en-IN")} titles match`
          : mode === "search" ? `No results for “${filters.q}” on this page${filters.genre || filters.year || filters.status !== "any" ? " with these filters" : ""}.` : "No titles match these filters."}</p>
        {found.items.length > 0 && <ResultGrid items={found.items} slug={region}/>}
        <Pager page={filters.page} pages={found.pages} href={p => link({page: p})}/>
      </>}
  </main>;
}
