import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, Play } from "lucide-react";
import { z } from "zod";
import { ReleaseCountdown } from "@/components/public/countdown";
import { FollowButton } from "@/components/public/follow";
import { art, CastRow, CrewGrid, Facts, PosterRow, Section, VideoGrid, WatchPanel } from "@/components/public/title-parts";
import { calendarZone } from "@/lib/public/calendar";
import { movie as loadMovie } from "@/lib/public/catalog";
import { countryNames } from "@/lib/public/domain";
import { regionCode } from "@/lib/public/region";
import { formatDay, formatRelease, kindLabel, primary, todayIn, type ReleaseInfo } from "@/lib/public/release";
import { publicMetadata, indexedRegion } from "@/lib/public/seo";
import { arrivalsFor } from "@/lib/public/arrivals";
import { keyCrew, movieReleases, trailer, watchOptions, youtube } from "@/lib/sources/catalog";

type Props = {params: Promise<{region: string; id: string}>};
const tmdbId = z.string().regex(/^[1-9]\d{0,8}$/).transform(Number);
const languages = new Intl.DisplayNames(["en"], {type: "language"});

async function load({params}: Props) {
  const {region, id} = await params;
  const code = regionCode(region);
  const parsed = tmdbId.safeParse(id);
  if (!parsed.success) notFound();
  // undefined: TMDB unreachable; null: no such film.
  return {region, code, id: parsed.data, movie: await loadMovie(parsed.data).catch(() => undefined)};
}

// Served from the cache and rebuilt in the background at most this often, so traffic spikes never hit TMDB or the database per visit.
// Rendered per visit, never stored as ISR: the set of title ids times countries is endless, and each stored page is a paid write.
export const dynamic = "force-dynamic";

export async function generateMetadata(props: Props) {
  const {region, code, id, movie} = await load(props);
  const country = countryNames.of(code);
  return publicMetadata(`/${region}/movie/${id}`, movie ? `${movie.title}${movie.release_date ? ` (${movie.release_date.slice(0, 4)})` : ""}` : "Movie",
    movie ? `${movie.title}: release dates for ${country}, where to watch, cast, crew and trailers.` : `Movies for ${country}.`, indexedRegion(code) && !!movie,
    movie?.backdrop_path ? art("w1280", movie.backdrop_path) : null);
}

export default async function MoviePage(props: Props) {
  const {region, code, movie} = await load(props);
  if (movie === null) notFound();
  const country = countryNames.of(code) ?? code;
  if (!movie) return <main id="main" className="site-frame inner-page">
    <Link prefetch={false} className="page-back underline" href={"/" + region}>Back to discover</Link>
    <h1 className="mt-6 text-3xl">Movie details are unavailable</h1>
    <p className="mt-2 text-muted-foreground">TMDB could not be reached. Try again in a moment.</p>
  </main>;

  const zone = calendarZone(code);
  const today = todayIn(zone);
  const checked = new Date().toISOString();
  const all = movieReleases(movie, checked);
  const local = all.filter(info => info.region === code);
  const pick = (kinds: ReleaseInfo["kind"][], list: ReleaseInfo[]) => primary(list.filter(info => kinds.includes(info.kind)), today);
  const theatrical = pick(["theatrical", "limited"], local);
  const digital = pick(["digital"], local);
  // Without a local date, the earliest wide cinema date anywhere, named by country.
  const worldwide = theatrical ? null : primary(all.filter(info => info.kind === "theatrical"), today);
  const arriving = await arrivalsFor(code, today, "movie", movie.id).catch(() => []);
  // The soonest upcoming local release (cinema, digital or a named streaming arrival), else the latest one.
  // Arrivals come first so a same-day tie shows the release that names its platform.
  const headline = primary([...arriving, theatrical, digital].filter((info): info is ReleaseInfo => info !== null), today) ?? worldwide;
  const video = trailer(movie.videos.results);
  const options = watchOptions(movie["watch/providers"], code);
  const crew = keyCrew(movie.credits.crew);
  const cast = [...movie.credits.cast].sort((a, b) => a.order - b.order);
  const more = movie.recommendations.results.length ? movie.recommendations.results : movie.similar.results;
  const meta = [movie.release_date?.slice(0, 4), movie.runtime ? `${Math.floor(movie.runtime / 60)}h ${movie.runtime % 60}m` : null,
    movie.genres.map(g => g.name).join(" · ")].filter(Boolean);
  const where = headline?.region ? countryNames.of(headline.region) ?? headline.region : country;

  return <main id="main" className="title-page">
    <article className="title-hero">
      {movie.backdrop_path && <Image src={art("w1280", movie.backdrop_path)} alt="" fill unoptimized priority sizes="100vw" className="title-art"/>}
      <div className="site-frame title-hero-grid">
        <nav aria-label="Breadcrumb" className="title-crumbs"><Link prefetch={false} href={"/" + region}>Discover</Link><span aria-hidden="true">/</span><span>Movies</span></nav>
        {movie.poster_path && <div className="title-poster"><Image src={art("w500", movie.poster_path)} alt={movie.title + " poster"} fill unoptimized priority sizes="(max-width: 700px) 45vw, 18rem"/></div>}
        <div className="title-copy">
          <p className="title-kind">Movie{movie.status && movie.status !== "Released" ? " · " + movie.status : ""}</p>
          <h1 className="title-name">{movie.title}</h1>
          {movie.original_title && movie.original_title !== movie.title && <p className="title-original">{movie.original_title}</p>}
          <p className="title-meta">{meta.join("  ·  ")}{movie.vote_count >= 20 && <span className="title-rating">★ {movie.vote_average.toFixed(1)} <small>TMDB · {movie.vote_count.toLocaleString("en-IN")} votes</small></span>}</p>
          {headline && <div className="title-release">
            <ReleaseCountdown info={headline} today={today} zone={zone}/>
            <p className="title-date">{headline.kind === "streaming" ? `Streaming on ${headline.provider}` : kindLabel[headline.kind]} · {where} · <time dateTime={headline.date ?? undefined}>{formatRelease(headline)}</time>
              {!theatrical && worldwide && <span className="detail-muted"> · No {country} cinema date listed yet</span>}</p>
          </div>}
          {movie.tagline && <p className="title-tagline">{movie.tagline}</p>}
          {movie.overview && <p className="title-overview">{movie.overview}</p>}
          <div className="title-actions">
            {video && <a className="pill pill-red" href={"https://www.youtube.com/watch?v=" + video.key} target="_blank" rel="noopener noreferrer"
              aria-label={`Watch the ${movie.title} trailer on YouTube (opens in new tab)`}><Play size={16} fill="currentColor" aria-hidden="true"/> Watch trailer</a>}
            <FollowButton item={{type: "movie", id: movie.id, title: movie.title, poster: movie.poster_path, region: code, release: headline}}/>
            <a className="pill pill-line" href={`https://www.themoviedb.org/movie/${movie.id}`} target="_blank" rel="noopener noreferrer">TMDB <ArrowUpRight size={16} aria-hidden="true"/></a>
          </div>
        </div>
      </div>
    </article>

    <div className="site-frame title-body">
      <Section id="watch" title={`Where to watch in ${country}`}>
        <WatchPanel options={options} country={country} theatrical={theatrical} digital={digital} arriving={arriving} today={today}/>
      </Section>
      <Section id="cast" title="Cast and characters"><CastRow cast={cast} slug={region}/></Section>
      {crew.length > 0 && <Section id="crew" title="Crew"><CrewGrid crew={crew} slug={region}/></Section>}
      <div className="title-columns">
        <Section id="story" title="Storyline" className="title-story">
          <p className="title-overview">{movie.overview || "No synopsis on TMDB yet."}</p>
          {local.length > 0 && <>
            <h3 className="facts-title">Release dates in {country}</h3>
            <ul className="date-list">{local.sort((a, b) => a.date!.localeCompare(b.date!)).map(info => <li key={info.kind + info.date + info.label}>
              <span>{kindLabel[info.kind]}{info.label ? ` · ${info.label}` : ""}</span><strong>{formatRelease(info, "short")}</strong></li>)}</ul>
            <p className="detail-muted">Listed on TMDB, not verified. Checked {new Date(checked).toISOString().slice(0, 10)}.</p>
          </>}
        </Section>
        <Section id="details" title="Details" className="title-facts">
          <Facts rows={[
            ["First release", formatDay(movie.release_date)],
            ["Runtime", movie.runtime ? `${movie.runtime} minutes` : null],
            ["Genres", movie.genres.map(g => g.name).join(", ")],
            ["Original language", movie.original_language ? languages.of(movie.original_language) : null],
            ["Spoken languages", movie.spoken_languages.map(l => l.english_name).join(", ")],
            ["Country of origin", movie.production_countries.map(c => c.name).join(", ")],
            ["Production", movie.production_companies.map(c => c.name).join(", ")],
            ["Franchise", movie.belongs_to_collection?.name ?? null],
          ]}/>
        </Section>
      </div>
      {youtube(movie.videos.results).length > 0 && <Section id="videos" title="Trailers and videos"><VideoGrid videos={youtube(movie.videos.results)}/></Section>}
      {more.length > 0 && <Section id="more" title="More like this"><PosterRow items={more} slug={region} label="Recommended titles"/></Section>}
    </div>
  </main>;
}
