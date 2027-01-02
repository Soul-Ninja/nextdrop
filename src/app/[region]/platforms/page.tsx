import Link from "next/link";
import { PlatformTiles } from "@/components/public/sections";
import { countryNames } from "@/lib/public/domain";
import { services } from "@/lib/public/feeds";
import { regionCode } from "@/lib/public/region";
import { publicMetadata, indexedRegion } from "@/lib/public/seo";

type Props = {params: Promise<{region: string}>};

// Rendered per request and cached by Vercel's CDN for an hour (next.config.ts), so traffic spikes never hit TMDB per visit.
// Not ISR, which spends the free plan's monthly write allowance on every rebuild.
export const dynamic = "force-dynamic";

export async function generateMetadata({params}: Props) {
  const {region} = await params;
  const code = regionCode(region);
  return publicMetadata(`/${region}/platforms`, `Streaming platforms in ${countryNames.of(code)}`,
    `Browse what's on each streaming service in ${countryNames.of(code)}.`, indexedRegion(code));
}

export default async function Platforms({params}: Props) {
  const {region} = await params;
  const code = regionCode(region);
  const country = countryNames.of(code) ?? code;
  const list = await services(code).catch(() => null);
  return <main id="main" className="site-frame inner-page">
    <Link prefetch={false} className="page-back underline" href={"/" + region}>Back to discover</Link>
    <div className="inner-hero my-6">
      <h1 className="summary">Platforms</h1>
      <p className="mt-4 text-muted-foreground">Streaming services in {country}. Pick one to see its popular and recent titles.</p>
    </div>
    {list === null ? <p className="detail-empty">Platforms could not be loaded. Try again in a moment.</p>
      : list.length ? <PlatformTiles items={list} slug={region}/> : <p className="detail-empty">No streaming services are listed for {country}.</p>}
  </main>;
}
