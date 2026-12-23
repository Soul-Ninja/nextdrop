import Link from "next/link";
import { regionCode } from "@/lib/public/region";
import { Disc3, Film, MonitorPlay, Ticket } from "lucide-react";
import { notFound } from "next/navigation";
import { z } from "zod";
import { title, movieSeo } from "@/lib/public/read";
import { countryNames, stages } from "@/lib/public/domain";
import { ReleaseRow } from "@/components/public/releases";
import { SaveTitle } from "@/components/public/watchlist";
import { moviePath, publicMetadata, movieSchema, serializeSchema, siteOrigin } from "@/lib/public/seo";

type Props = {params:Promise<{region:string;id:string}>;searchParams:Promise<{cursor?:string}>};
export async function generateMetadata({params,searchParams}:Props) {
  const {region,id} = await params;
  const code = regionCode(region);
  const [movie,canonical] = z.uuid().safeParse(id).success ? await Promise.all([
    title({region:code,limit:1,cursor:0},id).catch(()=>null),
    movieSeo(code,id).catch(()=>undefined),
  ]) : [null,undefined];
  const name = movie?.title.title;
  const country = countryNames.of(code);
  return publicMetadata(moviePath(canonical ?? code,id),name ? `${name} release timeline in ${country}` : "Movie",
    name ? `See the published release dates and source links for ${name} in ${country}, from theatres to home viewing.`
      : `Browse published movie release timelines for ${country}.`,
    Boolean(movie && canonical === code && !Object.values(await searchParams).some(Boolean)));
}

export default async function Timeline({params,searchParams}:Props) {
  const {region,id} = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const cursor = z.string().regex(/^\d{1,7}$/).transform(Number).safeParse((await searchParams).cursor).data ?? 0;
  const code = regionCode(region);
  const [movie,canonical] = await Promise.all([
    title({region:code,limit:24,cursor},id).catch(()=>undefined),
    movieSeo(code,id).catch(()=>undefined),
  ]);
  if (movie === null) notFound();
  const origin = siteOrigin();
  const schema = origin && movie && canonical === code && !Object.values(await searchParams).some(Boolean)
    ? movieSchema(origin,code,movie.title) : null;
  return <main id="main" className="site-frame inner-page">
    {schema && <script type="application/ld+json" dangerouslySetInnerHTML={{__html:serializeSchema(schema)}}/>}
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
      <Link prefetch={false} className="page-back underline" href={"/"+region}>{countryNames.of(code)} release radar</Link>
      {movie && <><span aria-hidden="true">/</span><span aria-current="page">{movie.title.title}</span></>}
    </nav>
    {!movie ? <h1 className="mt-6 text-3xl">Release data is unavailable</h1> : <>
      <div className="inner-hero my-6 flex flex-wrap items-end justify-between gap-5">
        <div><h1 className="summary text-5xl md:text-7xl">{movie.title.title}</h1>
          <p className="mt-3 text-muted-foreground">{[movie.title.release_year,countryNames.of(code)].filter(Boolean).join(" · ")}</p></div>
        <SaveTitle title={movie.title} region={region.toUpperCase()}/>
      </div>
      <div className="timeline-stack">
        {stages.map((stage,index)=>{
          const rows = movie.items.filter(row=>stage.types.includes(row.release_type));
          if (stage.label === "Physical" && !rows.length) return null;
          const Icon = [Ticket,Film,MonitorPlay,Disc3][index];
          return <section key={stage.label} className="console-panel">
            <div className="console-header"><h2 className="console-heading"><Icon aria-hidden="true"/>{stage.label}</h2></div>
            {rows.length ? <ul>{rows.map(row=><ReleaseRow key={row.id} row={row}/>)}</ul>
              : <p className="mt-3 text-muted-foreground">{cursor || movie.nextCursor ? "No entries on this page." : "No published information."}</p>}
          </section>;
        })}
      </div>
      {movie.nextCursor && <Link prefetch={false} className="mt-6 inline-block underline" href={`?cursor=${movie.nextCursor}`}>More timeline entries</Link>}
    </>}
  </main>;
}
