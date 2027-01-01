import { ListHead, ResultGrid, Tabs, linker } from "@/components/public/browse-parts";
import { DatedGroups, RecentRow } from "@/components/public/sections";
import { genreOptions } from "@/lib/public/browse";
import { calendarZone } from "@/lib/public/calendar";
import { countryNames } from "@/lib/public/domain";
import { arrivalCards, digitalList, onService, services } from "@/lib/public/feeds";
import { arrivals } from "@/lib/public/arrivals";
import { regionCode } from "@/lib/public/region";
import { todayIn } from "@/lib/public/release";
import { publicMetadata, indexedRegion } from "@/lib/public/seo";

const SHOWN = 40; // scheduled arrivals drawn per view, each needing a TMDB read
type Props = {params: Promise<{region: string}>; searchParams: Promise<Record<string, string | string[] | undefined>>};
const one = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;

export async function generateMetadata({params}: Props) {
  const {region} = await params;
  const code = regionCode(region);
  const country = countryNames.of(code);
  return publicMetadata(`/${region}/ott`, `OTT releases in ${country}`, `Digital release dates and new streaming titles in ${country}.`, indexedRegion(code));
}

export default async function Ott({params, searchParams}: Props) {
  const {region} = await params;
  const code = regionCode(region);
  const country = countryNames.of(code) ?? code;
  const zone = calendarZone(code);
  const today = todayIn(zone);
  const query = await searchParams;
  const [lists, streamers, arriving] = await Promise.all([genreOptions().catch(() => null), services(code).catch(() => []),
    arrivals(code, today).catch(() => [])]);
  // Named-platform arrivals (Movie of the Night) lead when there are any; otherwise TMDB's digital dates.
  const asked = one(query.when);
  const when = asked === "new" || asked === "dates" || (asked === "platforms" && arriving.length) ? asked : arriving.length ? "platforms" : "dates";
  const scheduled = [...new Map(arriving.map(a => [a.service, a.serviceName.replace(/^.* on /, "")])).entries()];
  const service = when === "platforms" ? scheduled.find(([id]) => id === one(query.service))?.[0] ?? null : null;
  // Movies or series, offered only when the scheduled list holds both.
  const kinds = new Set(arriving.map(a => a.type));
  const type = when === "platforms" && kinds.size > 1 ? (["movie", "tv"] as const).find(t => t === one(query.type)) ?? null : null;
  // A JustWatch platform narrows "New" only: TMDB names no platform for an upcoming digital date.
  const provider = when === "new" ? streamers.find(p => String(p.id) === one(query.provider)) ?? null : null;
  const genre = provider || when === "platforms" ? null : lists?.movie.find(g => String(g.id) === one(query.genre))?.id ?? null;
  const link = linker(`/${region}/ott`, {when, genre, provider: provider?.id ?? null, service, type});
  const listed = arriving.filter(a => (!service || a.service === service) && (!type || a.type === type)).length;
  const [rows, onPlatform, cards] = await Promise.all([
    when === "platforms" || provider ? null : digitalList(code, today, when === "new" ? "new" : "soon", genre).catch(() => null),
    provider ? onService(code, provider.id, today).catch(() => null) : null,
    when === "platforms" ? arrivalCards(code, today, SHOWN, service ?? undefined, type ?? undefined).catch(() => null) : null,
  ]);
  const tabs = [...(arriving.length ? [{href: link({when: "platforms", genre: null, provider: null}), label: "Arriving on platforms", on: when === "platforms"}] : []),
    {href: link({when: "dates", provider: null, service: null, type: null}), label: "Digital release dates", on: when === "dates"},
    {href: link({when: "new", service: null, type: null}), label: "New on digital", on: when === "new"}];
  return <main id="main" className="site-frame inner-page list-page">
    <ListHead title="OTT releases">
      <div className="list-controls">
        <Tabs label="View" items={tabs}/>
        {when === "platforms" && <div className="list-pair">
        {kinds.size > 1 && <Tabs label="Type" items={[{href: link({type: null}), label: "Movies and series", on: !type},
          {href: link({type: "movie"}), label: "Movies", on: type === "movie"}, {href: link({type: "tv"}), label: "Series", on: type === "tv"}]}/>}
        {scheduled.length > 1 && <Tabs label="Service" items={[{href: link({service: null}), label: "All services", on: !service},
          ...scheduled.map(([id, name]) => ({href: link({service: id}), label: name, on: service === id}))]}/>}
        </div>}
        {when === "new" && streamers.length > 0 && <Tabs label="Platform" items={[{href: link({provider: null}), label: "All platforms", on: !provider},
          ...streamers.slice(0, 14).map(p => ({href: link({provider: p.id, genre: null}), label: p.name, on: provider?.id === p.id}))]}/>}
        {when !== "platforms" && !provider && lists && <Tabs label="Genre" items={[{href: link({genre: null}), label: "All genres", on: genre === null},
          ...lists.movie.map(g => ({href: link({genre: g.id}), label: g.name, on: genre === g.id}))]}/>}
      </div>
    </ListHead>
    {when === "platforms" ? (!cards ? <p className="detail-empty">Scheduled arrivals could not be loaded. Try again in a moment.</p>
        : cards.length ? <>
          {listed > SHOWN && <p className="list-count" role="status">Showing the next {cards.length} of {listed} scheduled arrivals.{!service && (scheduled.length > 1 || kinds.size > 1) ? " Pick a service or type to narrow the list." : ""}</p>}
          <DatedGroups rows={cards} slug={region} today={today} zone={zone}/></>
        : <p className="detail-empty">No scheduled arrivals listed for this {type ? "service and type" : "service"} in {country}.</p>)
      : provider ? (!onPlatform ? <p className="detail-empty">Titles could not be loaded. Try again in a moment.</p>
        : onPlatform.recent.length ? <ResultGrid items={onPlatform.recent} slug={region}/>
        : <p className="detail-empty">No recent titles listed on {provider.name} in {country}.</p>)
      : !rows ? <p className="detail-empty">Digital dates could not be loaded. Try again in a moment.</p>
      : !rows.length ? <p className="detail-empty">No digital dates listed for {country}{genre ? " in this genre" : ""}.</p>
      : when === "dates" ? <DatedGroups rows={rows} slug={region} today={today} zone={zone}/>
      : <RecentRow rows={rows} slug={region} country={country} grid/>}
  </main>;
}
