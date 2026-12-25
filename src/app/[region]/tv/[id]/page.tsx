import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, Play } from "lucide-react";
import { z } from "zod";
import { ReleaseCountdown } from "@/components/public/countdown";
import { FollowButton } from "@/components/public/follow";
import { art, CastRow, CrewGrid, Facts, PosterRow, Section, VideoGrid, WatchPanel } from "@/components/public/title-parts";
import { calendarZone } from "@/lib/public/calendar";
import { series as loadSeries } from "@/lib/public/catalog";
import { countryNames } from "@/lib/public/domain";
import { regionCode } from "@/lib/public/region";
import { formatDay, formatRelease, primary, todayIn } from "@/lib/public/release";
import { publicMetadata, indexedRegion } from "@/lib/public/seo";
import { arrivalsFor } from "@/lib/public/arrivals";
import { seriesReleases, trailer, watchOptions, youtube } from "@/lib/sources/catalog";

type Props = {params: Promise<{region: string; id: string}>};
const tmdbId = z.string().regex(/^[1-9]\d{0,8}$/).transform(Number);
const languages = new Intl.DisplayNames(["en"], {type: "language"});

async function load({params}: Props) {
  const {region, id} = await params;
  const code = regionCode(region);
  const parsed = tmdbId.safeParse(id);
  if (!parsed.success) notFound();
  return {region, code, id: parsed.data, show: await loadSeries(parsed.data).catch(() => undefined)};
}

// Served from the cache and rebuilt in the background at most this often, so traffic spikes never hit TMDB or the database per visit.
// Rendered per visit, never stored as ISR: the set of title ids times countries is endless, and each stored page is a paid write.
export const dynamic = "force-dynamic";

export async function generateMetadata(props: Props) {
  const {region, code, id, show} = await load(props);
  return publicMetadata(`/${region}/tv/${id}`, show ? `${show.name} (TV series)` : "Series",
    show ? `${show.name}: seasons, next episode, where to watch in ${countryNames.of(code)}, cast and trailers.` : "TV series.", indexedRegion(code) && !!show,
    show?.backdrop_path ? art("w1280", show.backdrop_path) : null);
}

export default async function SeriesPage(props: Props) {
  const {region, code, show} = await load(props);
  if (show === null) notFound();
  const country = countryNames.of(code) ?? code;
  if (!show) return <main id="main" className="site-frame inner-page">
    <Link prefetch={false} className="page-back underline" href={"/" + region}>Back to discover</Link>
    <h1 className="mt-6 text-3xl">Series details are unavailable</h1>
    <p className="mt-2 text-muted-foreground">TMDB could not be reached. Try again in a moment.</p>
  </main>;

  const zone = calendarZone(code);
  const today = todayIn(zone);
  const releases = seriesReleases(show, new Date().toISOString());
  const next = releases.find(info => info.kind === "air") ?? null;
  const arriving = await arrivalsFor(code, today, "tv", show.id).catch(() => []);
  const headline = (next || arriving.length ? primary([...(next ? [next] : []), ...arriving], today) : null) ?? primary(releases, today);
  const video = trailer(show.videos.results);
  const options = watchOptions(show["watch/providers"], code);
  const cast = [...show.aggregate_credits.cast].sort((a, b) => a.order - b.order).map(member => ({
    id: member.id, name: member.name, profile_path: member.profile_path,
    character: member.roles.map(role => role.character).filter(Boolean).slice(0, 2).join(" / "),
    extra: member.total_episode_count ? `${member.total_episode_count} episode${member.total_episode_count === 1 ? "" : "s"}` : undefined,
  }));
  const crew = [
    ...show.created_by.map(person => ({id: person.id, name: person.name, jobs: ["Creator"]})),
    ...show.aggregate_credits.crew.filter(member => member.jobs.some(job => ["Executive Producer", "Showrunner", "Original Music Composer"].includes(job.job)))
      .sort((a, b) => Math.max(...b.jobs.map(j => j.episode_count)) - Math.max(...a.jobs.map(j => j.episode_count)))
      .slice(0, 9).map(member => ({id: member.id, name: member.name,
        jobs: member.jobs.map(job => job.job === "Original Music Composer" ? "Music" : job.job).slice(0, 2)})),
  ].filter((member, index, all) => all.findIndex(other => other.id === member.id) === index).slice(0, 12);
  const seasons = show.seasons.filter(season => season.season_number > 0 || show.seasons.length === 1);
  const runtime = show.episode_run_time[0];
  const meta = [
    show.first_air_date ? show.first_air_date.slice(0, 4) + (show.status === "Ended" && show.last_air_date ? "–" + show.last_air_date.slice(0, 4) : "–") : null,
    show.number_of_seasons ? `${show.number_of_seasons} season${show.number_of_seasons === 1 ? "" : "s"}` : null,
    show.number_of_episodes ? `${show.number_of_episodes} episodes` : null,
    show.genres.map(g => g.name).join(" · "),
  ].filter(Boolean);

  return <main id="main" className="title-page">
    <article className="title-hero">
      {show.backdrop_path && <Image src={art("w1280", show.backdrop_path)} alt="" fill unoptimized priority sizes="100vw" className="title-art"/>}
      <div className="site-frame title-hero-grid">
        <nav aria-label="Breadcrumb" className="title-crumbs"><Link prefetch={false} href={"/" + region}>Discover</Link><span aria-hidden="true">/</span><span>Series</span></nav>
        {show.poster_path && <div className="title-poster"><Image src={art("w500", show.poster_path)} alt={show.name + " poster"} fill unoptimized priority sizes="(max-width: 700px) 45vw, 18rem"/></div>}
        <div className="title-copy">
          <p className="title-kind">Series{show.status ? " · " + show.status : ""}{show.networks[0] ? " · " + show.networks.map(n => n.name).slice(0, 2).join(", ") : ""}</p>
          <h1 className="title-name">{show.name}</h1>
          {show.original_name && show.original_name !== show.name && <p className="title-original">{show.original_name}</p>}
          <p className="title-meta">{meta.join("  ·  ")}{show.vote_count >= 20 && <span className="title-rating">★ {show.vote_average.toFixed(1)} <small>TMDB · {show.vote_count.toLocaleString("en-IN")} votes</small></span>}</p>
          {headline && <div className="title-release">
            <ReleaseCountdown info={headline} today={today} zone={zone}/>
            <p className="title-date">{headline.kind === "streaming" ? `Streaming on ${headline.provider}` : headline === next ? `Next episode · ${next.label}` : headline.label} · <time dateTime={headline.date ?? undefined}>{formatRelease(headline)}</time>
              {next && show.next_episode_to_air?.name ? <span className="detail-muted"> · “{show.next_episode_to_air.name}”</span> : null}</p>
          </div>}
          {show.overview && <p className="title-overview">{show.overview}</p>}
          <div className="title-actions">
            {video && <a className="pill pill-red" href={"https://www.youtube.com/watch?v=" + video.key} target="_blank" rel="noopener noreferrer"
              aria-label={`Watch the ${show.name} trailer on YouTube (opens in new tab)`}><Play size={16} fill="currentColor" aria-hidden="true"/> Watch trailer</a>}
            <FollowButton item={{type: "tv", id: show.id, title: show.name, poster: show.poster_path, region: code, release: headline}}/>
            <a className="pill pill-line" href={`https://www.themoviedb.org/tv/${show.id}`} target="_blank" rel="noopener noreferrer">TMDB <ArrowUpRight size={16} aria-hidden="true"/></a>
          </div>
        </div>
      </div>
    </article>

    <div className="site-frame title-body">
      <Section id="watch" title={`Where to watch in ${country}`}><WatchPanel options={options} country={country} arriving={arriving} today={today}/></Section>
      {seasons.length > 0 && <Section id="seasons" title="Seasons" aside={<span className="detail-muted">{show.number_of_episodes} episodes in all</span>}>
        <ul className="season-row">{seasons.map(season => {
          const upcoming = !season.air_date || season.air_date > today;
          return <li key={season.season_number} className="season-card" data-upcoming={upcoming || undefined}>
            <span className="season-poster">{season.poster_path ? <Image src={art("w185", season.poster_path)} alt="" fill unoptimized sizes="8rem"/> : null}</span>
            <span className="season-copy">
              <span className="season-name">{season.name}</span>
              <span className="season-meta">{season.air_date ? (upcoming ? "Premieres " : "") + formatDay(season.air_date) : "Date to be announced"}{season.episode_count ? ` · ${season.episode_count} episodes` : ""}</span>
              {upcoming && <span className="count-chip count-hot">Upcoming</span>}
              {season.overview && <span className="season-overview">{season.overview}</span>}
            </span>
          </li>;
        })}</ul>
        <p className="detail-muted season-note">Air dates listed on TMDB, not verified. Episode dates are the original broadcast dates and may differ by platform in {country}.</p>
      </Section>}
      <Section id="cast" title="Cast and characters"><CastRow cast={cast} slug={region}/></Section>
      {crew.length > 0 && <Section id="crew" title="Creators and crew"><CrewGrid crew={crew} slug={region}/></Section>}
      <div className="title-columns">
        <Section id="story" title="Storyline" className="title-story"><p className="title-overview">{show.overview || "No synopsis on TMDB yet."}</p></Section>
        <Section id="details" title="Details" className="title-facts">
          <Facts rows={[
            ["First aired", formatDay(show.first_air_date)],
            ["Last aired", show.last_air_date && show.last_air_date !== show.first_air_date ? formatDay(show.last_air_date) : null],
            ["Status", show.status],
            ["Episode length", runtime ? `${runtime} minutes` : null],
            ["Networks", show.networks.map(n => n.name).join(", ")],
            ["Genres", show.genres.map(g => g.name).join(", ")],
            ["Original language", show.original_language ? languages.of(show.original_language) : null],
            ["Country of origin", show.origin_country.map(c => countryNames.of(c) ?? c).join(", ")],
            ["Production", show.production_companies.map(c => c.name).join(", ")],
          ]}/>
        </Section>
      </div>
      {youtube(show.videos.results).length > 0 && <Section id="videos" title="Trailers and videos"><VideoGrid videos={youtube(show.videos.results)}/></Section>}
      {show.recommendations.results.length > 0 && <Section id="more" title="More like this">
        <PosterRow items={show.recommendations.results.map(item => ({...item, media_type: item.media_type ?? "tv"}))} slug={region} label="Recommended series"/></Section>}
    </div>
  </main>;
}
