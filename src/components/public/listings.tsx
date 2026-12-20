import Image from "next/image";
import Link from "next/link";
import type { Upcoming } from "@/lib/sources/upcoming";

const shortDate = new Intl.DateTimeFormat("en-GB",{timeZone:"UTC",day:"numeric",month:"short",year:"numeric"});
const names = new Intl.DisplayNames(["en"],{type:"region"});

// Upcoming cinema dates as TMDB lists them. Labelled as listings: they are not reviewed NextDrop records.
export function Listings({films,slug,country}:{films:Upcoming[];slug:string;country:string}) {
  if (!films.length) return null;
  return <section className="console-panel" aria-labelledby="listings">
    <div className="console-header">
      <h2 id="listings" className="console-heading">Coming to cinemas</h2>
      <span className="date-window">TMDB listings · not verified</span>
    </div>
    <ul className="listing-grid">
      {films.map(film=><li key={film.id}>
        <Link href={`/${slug}/movie/${film.id}`} className="poster-card"
          aria-label={`${film.title}, ${film.limited ? "limited cinema release" : "in cinemas"} in ${names.of(film.country) ?? film.country} on ${shortDate.format(new Date(film.date))}`}>
          {film.poster && <Image src={"https://image.tmdb.org/t/p/w342"+film.poster} alt="" fill unoptimized
            sizes="(max-width: 700px) 45vw, 12rem"/>}
          <span className="poster-meta"><span className="poster-name">{film.title}</span>
            <span className="poster-date">{shortDate.format(new Date(film.date))} · {film.country}</span></span>
        </Link>
      </li>)}
    </ul>
    {films.some(film=>!film.regional) && <p className="listing-note">
      Films without a {country} date show their earliest cinema date elsewhere, with that country&apos;s code.
    </p>}
  </section>;
}
