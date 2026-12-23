import { ListHead, Tabs, linker } from "@/components/public/browse-parts";
import { RecentRow, Schedule } from "@/components/public/sections";
import { genreOptions } from "@/lib/public/browse";
import { calendarZone } from "@/lib/public/calendar";
import { countryNames } from "@/lib/public/domain";
import { theatreList } from "@/lib/public/feeds";
import { regionCode } from "@/lib/public/region";
import { todayIn } from "@/lib/public/release";
import { publicMetadata, indexedRegion } from "@/lib/public/seo";

type Props = {params: Promise<{region: string}>; searchParams: Promise<Record<string, string | string[] | undefined>>};
const one = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;

export async function generateMetadata({params}: Props) {
  const {region} = await params;
  const code = regionCode(region);
  const country = countryNames.of(code);
  return publicMetadata(`/${region}/theatres`, `Coming to theatres in ${country}`, `Cinema release dates listed for ${country}.`, indexedRegion(code));
}

export default async function Theatres({params, searchParams}: Props) {
  const {region} = await params;
  const code = regionCode(region);
  const country = countryNames.of(code) ?? code;
  const zone = calendarZone(code);
  const today = todayIn(zone);
  const query = await searchParams;
  const when = one(query.when) === "now" ? "now" : "soon";
  const lists = await genreOptions().catch(() => null);
  const genre = lists?.movie.find(g => String(g.id) === one(query.genre))?.id ?? null;
  const link = linker(`/${region}/theatres`, {when: when === "soon" ? null : when, genre});
  const rows = await theatreList(code, today, when, genre).catch(() => null);
  return <main id="main" className="site-frame inner-page list-page">
    <ListHead title="Theatres" note={when === "soon"
      ? `Cinema dates listed on TMDB for ${country} over the next six months, soonest first. Listed, not verified.`
      : `Films released in ${country} cinemas in the last six weeks, newest first. A release date does not confirm a film is still showing.`}>
      <div className="list-controls">
        <Tabs label="When" items={[{href: link({when: null}), label: "Coming soon", on: when === "soon"},
          {href: link({when: "now"}), label: "Recently released", on: when === "now"}]}/>
        {lists && <Tabs label="Genre" items={[{href: link({genre: null}), label: "All genres", on: genre === null},
          ...lists.movie.map(g => ({href: link({genre: g.id}), label: g.name, on: genre === g.id}))]}/>}
      </div>
    </ListHead>
    {!rows ? <p className="detail-empty">Cinema dates could not be loaded from TMDB. Try again in a moment.</p>
      : !rows.length ? <p className="detail-empty">No cinema dates listed for {country}{genre ? " in this genre" : ""}.</p>
      : when === "soon" ? <Schedule rows={rows} slug={region} today={today} zone={zone}/>
      : <RecentRow rows={rows} slug={region} country={country} grid/>}
  </main>;
}
