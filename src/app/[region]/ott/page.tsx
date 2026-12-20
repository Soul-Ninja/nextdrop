import { ListHead, ResultGrid, Tabs, linker } from "@/components/public/browse-parts";
import { DigitalStrip, RecentRow } from "@/components/public/sections";
import { genreOptions } from "@/lib/public/browse";
import { calendarZone } from "@/lib/public/calendar";
import { countryNames } from "@/lib/public/domain";
import { digitalList, onService, services } from "@/lib/public/feeds";
import { regionCode } from "@/lib/public/region";
import { todayIn } from "@/lib/public/release";
import { publicMetadata } from "@/lib/public/seo";

type Props = {params: Promise<{region: string}>; searchParams: Promise<Record<string, string | string[] | undefined>>};
const one = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;

export async function generateMetadata({params}: Props) {
  const {region} = await params;
  const country = countryNames.of(regionCode(region));
  return publicMetadata(`/${region}/ott`, `OTT releases in ${country}`, `Digital release dates and new streaming titles in ${country}.`, false);
}

export default async function Ott({params, searchParams}: Props) {
  const {region} = await params;
  const code = regionCode(region);
  const country = countryNames.of(code) ?? code;
  const zone = calendarZone(code);
  const today = todayIn(zone);
  const query = await searchParams;
  const when = one(query.when) === "new" ? "new" : "soon";
  const [lists, streamers] = await Promise.all([genreOptions().catch(() => null), services(code).catch(() => [])]);
  // A platform narrows "New" only: TMDB names no platform for an upcoming digital date.
  const provider = when === "new" ? streamers.find(p => String(p.id) === one(query.provider)) ?? null : null;
  const genre = provider ? null : lists?.movie.find(g => String(g.id) === one(query.genre))?.id ?? null;
  const link = linker(`/${region}/ott`, {when: when === "soon" ? null : when, genre, provider: provider?.id ?? null});
  const [rows, onPlatform] = await Promise.all([
    provider ? null : digitalList(code, today, when, genre).catch(() => null),
    provider ? onService(code, provider.id, today).catch(() => null) : null,
  ]);
  return <main id="main" className="site-frame inner-page list-page">
    <ListHead title="OTT releases" note={when === "soon"
      ? `Upcoming digital release dates listed on TMDB for ${country}. TMDB lists the date, not the service, so a platform is shown only once a title streams.`
      : provider ? `Recently released titles streaming on ${provider.name} in ${country} now, from JustWatch via TMDB. Release dates are first releases, not the day a title joined ${provider.name}.`
      : `Films released digitally in ${country} in the last six weeks, with where each one streams now.`}>
      <div className="list-controls">
        <Tabs label="When" items={[{href: link({when: null, provider: null}), label: "Coming soon", on: when === "soon"},
          {href: link({when: "new"}), label: "New on digital", on: when === "new"}]}/>
        {when === "new" && streamers.length > 0 && <Tabs label="Platform" items={[{href: link({provider: null}), label: "All platforms", on: !provider},
          ...streamers.slice(0, 14).map(p => ({href: link({provider: p.id, genre: null}), label: p.name, on: provider?.id === p.id}))]}/>}
        {!provider && lists && <Tabs label="Genre" items={[{href: link({genre: null}), label: "All genres", on: genre === null},
          ...lists.movie.map(g => ({href: link({genre: g.id}), label: g.name, on: genre === g.id}))]}/>}
      </div>
    </ListHead>
    {provider ? (!onPlatform ? <p className="detail-empty">Titles could not be loaded from TMDB. Try again in a moment.</p>
        : onPlatform.recent.length ? <ResultGrid items={onPlatform.recent} slug={region}/>
        : <p className="detail-empty">No recent titles listed on {provider.name} in {country}.</p>)
      : !rows ? <p className="detail-empty">Digital dates could not be loaded from TMDB. Try again in a moment.</p>
      : !rows.length ? <p className="detail-empty">No digital dates listed for {country}{genre ? " in this genre" : ""}.</p>
      : when === "soon" ? <DigitalStrip rows={rows} slug={region} today={today} zone={zone} grid/>
      : <RecentRow rows={rows} slug={region} country={country} grid/>}
  </main>;
}
