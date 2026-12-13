import Link from "next/link";
import { ArrowUpRight, CalendarDays } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { ReleaseRow } from "@/components/public/releases";
import { releases, updates, platforms, titles, regionalSeo } from "@/lib/public/read";
import { countryNames, releaseDate, statusLabel } from "@/lib/public/domain";
import { week } from "@/lib/public/calendar";
import { publicMetadata, radarPath } from "@/lib/public/seo";

type Props = {params: Promise<{region:string}>; searchParams: Promise<Record<string,string|string[]|undefined>>};
export async function generateMetadata({params,searchParams}:Props) {
  const region = (await params).region.toUpperCase();
  const country = countryNames.of(region);
  const filtered = Object.values(await searchParams).some(Boolean);
  const catalog = filtered ? null : await regionalSeo(region,0).catch(()=>null);
  return publicMetadata(radarPath(region),`${country} release radar`,
    `Browse movie release timelines for ${country}, with theatrical, digital and subscription updates and supporting evidence.`,
    Boolean(catalog?.eligible));
}

export default async function Radar({params,searchParams}:Props) {
  const {region:slug} = await params;
  const region = slug.toUpperCase();
  const filters = await searchParams;
  const provider = z.uuid().safeParse(filters.provider).data;
  const term = z.string().trim().max(100).safeParse(filters.q).data ?? "";
  const offset = (value: unknown) => z.string().regex(/^\d{1,7}$/).transform(Number).safeParse(value).data ?? 0;
  const range = week(region);
  const q = {region,limit:12,cursor:offset(filters.cursor)};
  const [board,news,options,found,catalog] = await Promise.all([
    releases(q,{...range,provider}).catch(()=>null),
    updates({region,limit:8,cursor:offset(filters.updates)}).catch(()=>null),
    platforms(region).catch(()=>[]),
    term ? titles({region,limit:12,cursor:offset(filters.search)},term).catch(()=>null) : null,
    regionalSeo(region,offset(filters.movies)).catch(()=>null),
  ]);
  const windowLabel = [range.from,range.to].map(date=>new Intl.DateTimeFormat("en",{
    timeZone:"UTC",day:"numeric",month:"short",year:"numeric",
  }).format(new Date(date))).join(" – ");
  function link(key:string,value:string,anchor = "") {
    const query = new URLSearchParams();
    for (const [k,v] of Object.entries(filters)) if (typeof v === "string") query.set(k,v);
    query.set(key,value);
    return `/${slug}?${query}${anchor}`;
  }

  return <main id="main" className="mx-auto grid min-h-[70vh] max-w-6xl gap-10 px-5 pb-16 pt-10 md:px-9 md:pt-14">
    <section className="grid gap-7 border-b border-border pb-8">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <h1 className="summary text-6xl sm:text-7xl">{countryNames.of(region)} release radar</h1>
          <p className="mt-4 max-w-xl text-muted-foreground">Track movies from theatres to digital rental, purchase and subscription streaming.</p>
        </div>
        <div className="flex items-center gap-3 border border-border bg-card px-4 py-3">
          <CalendarDays className="size-5 text-primary" aria-hidden="true"/>
          <div><p className="text-sm font-semibold">{countryNames.of(region)}</p>
            <p className="text-sm tabular-nums text-muted-foreground">{windowLabel}</p></div>
        </div>
      </div>
      <form method="get">
        <FieldGroup className="flex flex-wrap items-end gap-3 sm:flex-row">
          <Field className="w-full flex-1 sm:min-w-48">
            <FieldLabel htmlFor="q">Find a movie</FieldLabel>
            <input id="q" name="q" type="search" maxLength={100} defaultValue={term} placeholder="Movie title" className="control w-full"/>
          </Field>
          <Field className="w-full sm:w-52">
            <FieldLabel htmlFor="provider">Platform</FieldLabel>
            <select id="provider" name="provider" defaultValue={provider ?? ""} className="control w-full">
              <option value="">All platforms</option>
              {options.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </Field>
          <Button type="submit" className="h-[2.6rem]">Apply filters</Button>
        </FieldGroup>
      </form>
    </section>
    {term && <section aria-labelledby="results">
      <h2 id="results" className="text-2xl font-semibold">Movie results</h2>
      {!found ? <p role="status">Movie search is temporarily unavailable.</p> : found.items.length
        ? <ul className="mt-3">{found.items.map(movie=><li key={movie.id} className="border-b border-border py-3">
          <Link className="underline" href={`/${slug}/titles/${movie.id}`}>{movie.title}</Link>
          {movie.release_year && <span className="ml-3 text-sm text-muted-foreground">{movie.release_year}</span>}
        </li>)}</ul> : <p className="mt-3 text-muted-foreground">No published movies match this search.</p>}
      {found?.nextCursor && <Link className="mt-4 inline-block underline" href={link("search",found.nextCursor,"#results")}>More movie results</Link>}
    </section>}
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
      <section aria-labelledby="weekly">
        <h2 id="weekly" className="text-2xl font-semibold">This week</h2>
        {board?.items.length ? <ul>{board.items.map(row=><ReleaseRow key={row.id} row={row} linked/>)}</ul> :
          <Empty className="mt-5 items-start rounded-none border border-border bg-card text-left">
            <EmptyHeader className="items-start"><EmptyTitle>{board ? "No published releases this week" : "Release data is unavailable"}</EmptyTitle>
              <EmptyDescription>{board ? "Browse the latest updates or change the platform filter." : "Try again later."}</EmptyDescription>
            </EmptyHeader>
          </Empty>}
        {board?.nextCursor && <Link className="mt-4 inline-block underline" href={link("cursor",board.nextCursor,"#weekly")}>More releases</Link>}
      </section>
      <section aria-labelledby="updates">
        <h2 id="updates" className="text-2xl font-semibold">Latest updates</h2>
        {news?.items.length ? <ul className="mt-3">{news.items.map(row=><li key={row.update_id} className="border-b border-border py-3">
          <Link href={`/${slug}/titles/${row.title_id}`} className="flex items-center justify-between gap-3 font-medium hover:text-primary">
            {row.title}<ArrowUpRight className="size-4 shrink-0" aria-hidden="true"/></Link>
          <p className="mt-1 text-sm text-muted-foreground">{statusLabel[row.status]} · {releaseDate(row)}</p>
          <p className="mt-1 text-xs text-muted-foreground">Updated {new Date(row.updated_at).toISOString().slice(0,10)} UTC</p>
        </li>)}</ul> : <p className="mt-5 text-muted-foreground">{news ? "No published updates." : "Updates are unavailable."}</p>}
        {news?.nextCursor && <Link className="mt-4 inline-block underline" href={link("updates",news.nextCursor,"#updates")}>Older updates</Link>}
      </section>
    </div>
    {Boolean(catalog?.items.length) && <section aria-labelledby="movies">
      <h2 id="movies" className="text-2xl font-semibold">Movies with confirmed release dates</h2>
      <ul className="mt-3 grid gap-x-8 sm:grid-cols-2">
        {catalog?.items.map(movie=><li key={movie.id} className="border-b border-border py-3">
          <Link className="underline hover:text-primary" href={`/${slug}/titles/${movie.id}`}>{movie.title}</Link>
          {movie.release_year && <span className="ml-3 text-sm text-muted-foreground">{movie.release_year}</span>}
        </li>)}
      </ul>
      {catalog?.nextCursor && <Link className="mt-4 inline-block underline" href={link("movies",catalog.nextCursor,"#movies")}>More movies</Link>}
    </section>}
  </main>;
}
