import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { art, PosterRow, Section } from "@/components/public/title-parts";
import { calendarZone } from "@/lib/public/calendar";
import { countryNames } from "@/lib/public/domain";
import { onService, services } from "@/lib/public/feeds";
import { regionCode } from "@/lib/public/region";
import { todayIn } from "@/lib/public/release";
import { publicMetadata, indexedRegion } from "@/lib/public/seo";

type Props = {params: Promise<{region: string; id: string}>};
const providerId = z.string().regex(/^[1-9]\d{0,6}$/).transform(Number);

async function load({params}: Props) {
  const {region, id} = await params;
  const code = regionCode(region);
  const parsed = providerId.safeParse(id);
  if (!parsed.success) notFound();
  const list = await services(code).catch(() => null);
  return {region, code, id: parsed.data, list, service: list?.find(item => item.id === parsed.data)};
}

// Served from the cache and rebuilt in the background at most this often, so traffic spikes never hit TMDB or the database per visit.
// Rendered per visit, never stored as ISR: the set of title ids times countries is endless, and each stored page is a paid write.
export const dynamic = "force-dynamic";

export async function generateMetadata(props: Props) {
  const {region, code, id, service} = await load(props);
  return publicMetadata(`/${region}/platforms/${id}`, service ? `${service.name} in ${countryNames.of(code)}` : "Platform",
    service ? `Popular and recently released movies and series on ${service.name} in ${countryNames.of(code)}.` : "Streaming platform.", indexedRegion(code) && !!service);
}

export default async function PlatformPage(props: Props) {
  const {region, code, id, list, service} = await load(props);
  const country = countryNames.of(code) ?? code;
  if (list && !service) notFound();
  const titles = await onService(code, id, todayIn(calendarZone(code))).catch(() => null);
  return <main id="main" className="title-page">
    <div className="site-frame platform-head">
      <Link prefetch={false} className="page-back underline" href={"/" + region + "/platforms"}>All platforms</Link>
      <div className="platform-hero">
        {service?.logo && <Image src={art("w154", service.logo)} alt="" width={84} height={84} unoptimized className="platform-hero-logo"/>}
        <div><h1 className="summary">{service?.name ?? "Platform"}</h1>
          <p className="mt-3 text-muted-foreground">What streams on {service?.name ?? "this service"} in {country}, from JustWatch via TMDB. Included with subscription, free or with ads; checked every few hours.</p></div>
      </div>
      {list && <nav className="ott-filter" aria-label="Other platforms">{list.slice(0, 14).map(item =>
        <Link prefetch={false} key={item.id} href={`/${region}/platforms/${item.id}`} className="ott-chip" aria-current={item.id === id ? "page" : undefined}>{item.name}</Link>)}</nav>}
    </div>
    <div className="site-frame title-body">
      {!titles ? <p className="detail-empty">Titles could not be loaded from TMDB. Try again in a moment.</p> : <>
        {titles.recent.length > 0 && <Section id="new" title="Recently released"><PosterRow items={titles.recent} slug={region} label={`Recent on ${service?.name}`}/></Section>}
        {titles.movies.length > 0 && <Section id="movies" title="Popular movies"><PosterRow items={titles.movies} slug={region} label="Popular movies"/></Section>}
        {titles.series.length > 0 && <Section id="series" title="Popular series"><PosterRow items={titles.series} slug={region} label="Popular series"/></Section>}
        {!titles.recent.length && !titles.movies.length && !titles.series.length && <p className="detail-empty">No titles listed for this platform in {country}.</p>}
        <p className="detail-muted">Upcoming arrivals by platform are not available from TMDB; titles appear here once they stream. Release dates are first releases, not the date a title joined {service?.name ?? "the service"}.</p>
      </>}
    </div>
  </main>;
}
