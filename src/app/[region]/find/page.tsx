import Image from "next/image";
import Link from "next/link";
import { Dropdown } from "@/components/public/dropdown";
import { FindAuto } from "@/components/public/find-auto";
import { ListHead, Pager, ResultGrid, linker } from "@/components/public/browse-parts";
import { art } from "@/components/public/title-parts";
import { findPage } from "@/lib/public/browse";
import { calendarZone } from "@/lib/public/calendar";
import { countryNames } from "@/lib/public/domain";
import { services } from "@/lib/public/feeds";
import { choosing, ERAS, LANGUAGES, LENGTHS, MOODS, parseFind, SHELVES, SORTS } from "@/lib/public/find";
import { regionCode } from "@/lib/public/region";
import { todayIn } from "@/lib/public/release";
import { publicMetadata } from "@/lib/public/seo";

// Rendered per visit: every filter combination is its own page, and caching them would spend ISR writes.
export const dynamic = "force-dynamic";

type Props = {params: Promise<{region: string}>; searchParams: Promise<Record<string, string | string[] | undefined>>};

export async function generateMetadata({params}: Props) {
  const {region} = await params;
  regionCode(region);
  return publicMetadata(`/${region}/find`, "Find something to watch",
    "Films and series by mood, language, era, length and the platforms you have. Save what you like to your watchlist.", false);
}

export default async function FindPage({params, searchParams}: Props) {
  const {region} = await params;
  const code = regionCode(region);
  const country = countryNames.of(code) ?? code;
  const today = todayIn(calendarZone(code));
  const f = parseFind(await searchParams);
  const streamers = (await services(code).catch(() => [])).slice(0, 10);
  const providers = f.providers.filter(id => streamers.some(s => s.id === id));
  const filters = {...f, providers};
  const found = await findPage(filters, code, today).catch(() => null);
  const base = `/${region}/find`;
  const link = linker(base, {type: filters.type === "movie" ? null : filters.type, mood: filters.mood, lang: filters.lang, era: filters.era,
    length: filters.length, sort: filters.sort === "popular" ? null : filters.sort, p: providers.length ? providers.map(String) : null});
  const moods = MOODS.filter(m => m[filters.type]);
  const noun = filters.type === "tv" ? "series" : "films";
  return <main id="main" className="site-frame inner-page list-page find-page">
    <ListHead title="Find something to watch">
      <p className="find-intro">Pick a mood, a language and the platforms you have. Save anything you like to your watchlist.</p>
    </ListHead>

    <nav className="find-shelves" aria-label="Quick picks">
      {SHELVES.map(shelf => <Link prefetch={false} key={shelf.label} className="ott-chip" href={`${base}?${new URLSearchParams(shelf.query)}`}>{shelf.label}</Link>)}
    </nav>

    <form method="get" action={base} className="find-form">
      <fieldset className="find-set">
        <legend className="filter-label">Watch</legend>
        <div className="find-chips">
          {([["movie", "Movies"], ["tv", "Series"]] as const).map(([value, label]) =>
            <label key={value} className="find-chip"><input type="radio" name="type" value={value} defaultChecked={filters.type === value} className="find-auto"/>{label}</label>)}
        </div>
      </fieldset>
      <fieldset className="find-set">
        <legend className="filter-label">Mood</legend>
        <div className="find-chips">
          <label className="find-chip"><input type="radio" name="mood" value="" defaultChecked={!filters.mood} className="find-auto"/>Any mood</label>
          {moods.map(m => <label key={m.id} className="find-chip">
            <input type="radio" name="mood" value={m.id} defaultChecked={filters.mood === m.id} className="find-auto"/>{m.label}</label>)}
        </div>
      </fieldset>
      {streamers.length > 0 && <fieldset className="find-set">
        <legend className="filter-label">On the platforms I have in {country}</legend>
        <div className="find-chips">
          {streamers.map(s => <label key={s.id} className="find-chip find-platform">
            <input type="checkbox" name="p" value={s.id} defaultChecked={providers.includes(s.id)} className="find-auto"/>
            {s.logo && <Image src={art("w92", s.logo)} alt="" width={22} height={22} unoptimized/>}{s.name}</label>)}
        </div>
      </fieldset>}
      <div className="find-more">
        <label><span className="filter-label">Language</span>
          <Dropdown name="lang" label="Language" submit defaultValue={filters.lang ?? ""}
            options={[{value: "", label: "Any language"}, ...LANGUAGES.map(([value, label]) => ({value, label}))]}/></label>
        <label><span className="filter-label">Era</span>
          <Dropdown name="era" label="Era" submit defaultValue={filters.era ?? ""}
            options={[{value: "", label: "Any time"}, ...ERAS.map(([value, label]) => ({value, label}))]}/></label>
        <label><span className="filter-label">{filters.type === "tv" ? "Episodes" : "Length"}</span>
          <Dropdown name="length" label={filters.type === "tv" ? "Episode length" : "Length"} submit defaultValue={filters.length ?? ""}
            options={[{value: "", label: "Any length"}, ...LENGTHS[filters.type].map(([value, label]) => ({value, label}))]}/></label>
        <label><span className="filter-label">Sort</span>
          <Dropdown name="sort" label="Sort" submit align="right" defaultValue={filters.sort}
            options={SORTS.map(([value, label]) => ({value, label}))}/></label>
        <button type="submit" className="pill pill-red find-submit">Show {noun}</button>
        {choosing(filters) && <Link prefetch={false} href={base} className="find-reset">Clear all</Link>}
      </div>
    </form>
    <FindAuto/>

    {!found ? <p className="detail-empty">Titles could not be loaded. Try again in a moment.</p> : <>
      <p className="list-count" role="status">{found.items.length
        ? `${found.total.toLocaleString("en-IN")} ${noun} match`
        : `No ${noun} match all of these. Try another mood or fewer platforms.`}</p>
      {found.items.length > 0 && <ResultGrid items={found.items} slug={region}/>}
      <Pager page={filters.page} pages={found.pages} href={p => link({page: p})}/>
    </>}
  </main>;
}
