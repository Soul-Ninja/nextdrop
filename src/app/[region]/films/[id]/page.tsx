import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, Play } from "lucide-react";
import { z } from "zod";
import { countryNames } from "@/lib/public/domain";
import { week } from "@/lib/public/calendar";
import { daysUntil } from "@/lib/public/days";
import { regionCode } from "@/lib/public/region";
import { publicMetadata } from "@/lib/public/seo";
import { film } from "@/lib/public/upcoming";

type Props = {params:Promise<{region:string;id:string}>};
const tmdbId = z.string().regex(/^[1-9]\d{0,8}$/).transform(Number);
const longDate = new Intl.DateTimeFormat("en-GB",{timeZone:"UTC",weekday:"short",day:"numeric",month:"long",year:"numeric"});

async function load({params}:Props) {
  const {region,id} = await params;
  const code = regionCode(region);
  const parsed = tmdbId.safeParse(id);
  if (!parsed.success) notFound();
  const today = week(code).from;
  // undefined: TMDB unreachable; null: TMDB has no future cinema date for this film.
  return {region,code,today,id:parsed.data,movie:await film(code,today,parsed.data).catch(()=>undefined)};
}

export async function generateMetadata(props:Props) {
  const {region,code,id,movie} = await load(props);
  const country = countryNames.of(code);
  // TMDB listings are not reviewed records, so these pages stay out of search indexes.
  return publicMetadata(`/${region}/films/${id}`,movie ? `${movie.title} cinema date` : "Film",
    movie ? `When ${movie.title} reaches cinemas, as listed on TMDB, for viewers in ${country}.` : `Upcoming films for ${country}.`,false);
}

export default async function FilmPage(props:Props) {
  const {region,code,today,movie} = await load(props);
  if (movie === null) notFound();
  const country = countryNames.of(code) ?? code;
  const back = <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
    <Link className="page-back underline" href={"/"+region}>{country} release radar</Link>
    {movie && <><span aria-hidden="true">/</span><span aria-current="page">{movie.title}</span></>}
  </nav>;
  if (!movie) return <main id="main" className="site-frame inner-page">{back}
    <h1 className="mt-6 text-3xl">Film details are unavailable</h1>
    <p className="mt-2 text-muted-foreground">TMDB could not be reached. Try again later.</p>
  </main>;

  const days = daysUntil(movie.date,today);
  const where = countryNames.of(movie.country) ?? movie.country;
  return <main id="main" className="site-frame inner-page">
    {back}
    <article className="film-hero">
      {movie.backdrop && <Image src={"https://image.tmdb.org/t/p/w1280"+movie.backdrop} alt="" fill unoptimized priority
        sizes="100vw" className="film-art"/>}
      {movie.poster && <div className="film-poster">
        <Image src={"https://image.tmdb.org/t/p/w500"+movie.poster} alt={movie.title+" poster"} fill unoptimized
          sizes="(max-width: 700px) 60vw, 18rem"/>
      </div>}
      <div className="film-copy">
        <h1 className="marquee-title">{movie.title}</h1>
        {movie.genres.length > 0 && <p className="marquee-genres">{movie.genres.join(" · ")}</p>}
        <div className="tally" role="timer" aria-label={days===0 ? "Out today in "+where : days+(days===1?" day":" days")+" to go"}>
          {days===0 ? <b className="tally-word" aria-hidden="true">Out today</b> : <>
            <b className="tally-digits" aria-hidden="true">{days}</b>
            <span className="tally-unit" aria-hidden="true">{days===1?"Day":"Days"}<br/>to go</span>
          </>}
        </div>
        <p className="tally-line">
          {movie.limited ? "Limited cinema release" : "In cinemas"} · {where} · <time dateTime={movie.date}>{longDate.format(new Date(movie.date))}</time>
        </p>
        <p className="tally-note">
          {movie.regional ? "" : "No "+country+" date listed yet · "}TMDB listing, not verified · time not announced
        </p>
        {movie.overview && <p className="film-overview">{movie.overview}</p>}
        <div className="marquee-actions">
          {movie.trailer && <a className="pill pill-red" href={"https://www.youtube.com/watch?v="+movie.trailer} target="_blank"
            rel="noopener noreferrer" aria-label={"Watch the official "+movie.title+" trailer on YouTube (opens in new tab)"}>
            <Play size={16} fill="currentColor" aria-hidden="true"/> Watch trailer</a>}
          <a className="pill pill-line" href={movie.source} target="_blank" rel="noopener noreferrer"
            aria-label={movie.title+" release dates on TMDB (opens in new tab)"}>TMDB listing <ArrowUpRight size={17} aria-hidden="true"/></a>
        </div>
      </div>
    </article>
  </main>;
}
