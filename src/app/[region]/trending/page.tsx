import { ListHead, Pager, ResultGrid, Tabs, TrendLead, linker } from "@/components/public/browse-parts";
import { isPerson, type FeedCard } from "@/lib/sources/catalog";
import { trendingPage } from "@/lib/public/browse";
import { regionCode } from "@/lib/public/region";
import { publicMetadata, indexedRegion } from "@/lib/public/seo";

type Props = {params: Promise<{region: string}>; searchParams: Promise<Record<string, string | string[] | undefined>>};
const one = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;

export async function generateMetadata({params}: Props) {
  const {region} = await params;
  const code = regionCode(region);
  return publicMetadata(`/${region}/trending`, "Trending movies and series", "What the world is watching on TMDB today and this week.", indexedRegion(code));
}

export default async function Trending({params, searchParams}: Props) {
  const {region} = await params;
  regionCode(region);
  const query = await searchParams;
  const media = (["movie", "tv"] as const).find(m => m === one(query.media)) ?? "all";
  const window = one(query.window) === "week" ? "week" : "day";
  const page = Math.min(20, Math.max(1, Number(one(query.page)) || 1));
  const link = linker(`/${region}/trending`, {media: media === "all" ? null : media, window: window === "day" ? null : window, page});
  const found = await trendingPage(media, window, page).catch(() => null);
  const pages = Math.min(20, found?.pages ?? 0);
  // Page one leads with the top three as large artwork; the grid continues the ranking from #4.
  const titles = (found?.items ?? []).filter((item): item is FeedCard => !isPerson(item));
  const lead = page === 1 && titles.length > 6 ? titles.slice(0, 3) : [];
  return <main id="main" className="site-frame inner-page list-page">
    <ListHead title="Trending">
      <div className="list-controls">
        <Tabs label="Type" items={[{href: link({media: null}), label: "All", on: media === "all"},
          {href: link({media: "movie"}), label: "Movies", on: media === "movie"}, {href: link({media: "tv"}), label: "Series", on: media === "tv"}]}/>
        <Tabs label="Period" items={[{href: link({window: null}), label: "Today", on: window === "day"},
          {href: link({window: "week"}), label: "This week", on: window === "week"}]}/>
      </div>
    </ListHead>
    {!found ? <p className="detail-empty">Trending titles could not be loaded from TMDB. Try again in a moment.</p>
      : titles.length ? <>
        {lead.length > 0 && <TrendLead items={lead} slug={region}/>}
        <ResultGrid items={titles.slice(lead.length)} slug={region} ranked={(page - 1) * 20 + 1 + lead.length}/>
      </>
      : <p className="detail-empty">Nothing is trending in this list right now.</p>}
    <Pager page={page} pages={pages} href={p => link({page: p})}/>
  </main>;
}
