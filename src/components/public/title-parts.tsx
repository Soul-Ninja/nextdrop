import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Clapperboard, MonitorPlay, Play, Ticket, Tv } from "lucide-react";
import type { Card, Video, WatchOptions } from "@/lib/sources/catalog";
import { formatRelease, type ReleaseInfo } from "@/lib/public/release";
import { MOTN_ABOUT } from "@/lib/sources/motn";

export const art = (size: string, path: string) => "https://image.tmdb.org/t/p/" + size + path;
const year = (value?: string | null) => value?.slice(0, 4) ?? "";

export function Section({id, title, aside, children, className = ""}:
  {id: string; title: string; aside?: React.ReactNode; children: React.ReactNode; className?: string}) {
  return <section className={"detail-section " + className} aria-labelledby={id}>
    <div className="detail-head"><h2 id={id} className="detail-title">{title}</h2>{aside}</div>
    {children}
  </section>;
}

// Posters link to their own detail pages; media type decides the route.
export function PosterRow({items, slug, label}: {items: Card[]; slug: string; label: string}) {
  const rows = items.filter(item => item.poster_path && (item.title || item.name)).slice(0, 16);
  if (!rows.length) return null;
  return <ul className="poster-row" aria-label={label}>
    {rows.map(item => {
      const tv = item.media_type === "tv" || (!item.title && !!item.name);
      const name = (item.title ?? item.name)!;
      const when = year(item.release_date ?? item.first_air_date);
      return <li key={(tv ? "tv" : "m") + item.id}>
        <Link prefetch={false} href={`/${slug}/${tv ? "tv" : "movie"}/${item.id}`} className="poster-card" aria-label={`${name}${when ? ", " + when : ""}${tv ? ", series" : ""}`}>
          <Image src={art("w342", item.poster_path!)} alt="" fill unoptimized sizes="10rem"/>
          {tv && <span className="poster-badge">Series</span>}
          <span className="poster-meta"><span className="poster-name">{name}</span>
            <span className="poster-date">{[when, item.vote_average ? "★ " + item.vote_average.toFixed(1) : ""].filter(Boolean).join(" · ")}</span></span>
        </Link>
      </li>;
    })}
  </ul>;
}

type CastCard = {id: number; name: string; character: string; profile_path: string | null; extra?: string};
export function CastRow({cast, slug}: {cast: CastCard[]; slug: string}) {
  if (!cast.length) return <p className="detail-empty">No cast listed on TMDB yet.</p>;
  const main = cast.slice(0, 14), rest = cast.slice(14);
  const cardFor = (person: CastCard) => <li key={person.id + person.character}>
    <Link prefetch={false} href={`/${slug}/person/${person.id}`} className="cast-card">
      <span className="cast-photo">{person.profile_path
        ? <Image src={art("w185", person.profile_path)} alt="" fill unoptimized sizes="9rem"/>
        : <span className="cast-initials" aria-hidden="true">{person.name.split(" ").map(part => part[0]).slice(0, 2).join("")}</span>}</span>
      <span className="cast-name">{person.name}</span>
      {person.character && <span className="cast-role">{person.character}</span>}
      {person.extra && <span className="cast-extra">{person.extra}</span>}
    </Link>
  </li>;
  return <>
    <ul className="cast-row" aria-label="Main cast">{main.map(cardFor)}</ul>
    {rest.length > 0 && <details className="cast-more">
      <summary>Full cast · {cast.length} people</summary>
      <ul className="cast-list">{rest.map(person => <li key={person.id + person.character}>
        <Link prefetch={false} href={`/${slug}/person/${person.id}`}>{person.name}</Link>{person.character && <span> as {person.character}</span>}
      </li>)}</ul>
    </details>}
  </>;
}

export function CrewGrid({crew, slug}: {crew: {id: number; name: string; jobs: string[]}[]; slug: string}) {
  if (!crew.length) return null;
  return <ul className="crew-grid" aria-label="Key crew">{crew.map(member => <li key={member.id}>
    <span className="crew-job">{member.jobs.join(", ")}</span>
    <Link prefetch={false} href={`/${slug}/person/${member.id}`} className="crew-name">{member.name}</Link>
  </li>)}</ul>;
}

function Logos({rows, kind}: {rows: {id: number; name: string; logo: string | null; type?: string}[]; kind: string}) {
  return <ul className="provider-row" aria-label={kind}>{rows.map(provider => <li key={provider.id} className="provider">
    {provider.logo ? <Image src={art("w92", provider.logo)} alt="" width={44} height={44} unoptimized className="provider-logo"/>
      : <span className="provider-logo" aria-hidden="true"/>}
    <span><span className="provider-name">{provider.name}</span>{provider.type && <span className="provider-type">{provider.type}</span>}</span>
  </li>)}</ul>;
}

// Where to watch, for one country. Streaming offers come from TMDB's JustWatch data; upcoming digital and
// cinema dates come from TMDB listings and never name a platform the source did not name.
// Series pass no theatrical/digital (undefined) and get the streaming block alone.
export function WatchPanel({options, country, theatrical, digital, arriving = [], today}:
  {options: WatchOptions; country: string; theatrical?: ReleaseInfo | null; digital?: ReleaseInfo | null; arriving?: ReleaseInfo[]; today: string}) {
  const film = theatrical !== undefined;
  const inCinemas = theatrical?.date && theatrical.date <= today && theatrical.date >= shift(today, -56);
  const cinemaSoon = theatrical?.date && theatrical.date > today;
  const digitalSoon = digital?.date && digital.date > today;
  const any = options.stream.length || options.rent.length || options.buy.length;
  return <div className={"watch-grid" + (film ? "" : " watch-solo")}>
    <div className="watch-block">
      <h3 className="watch-title"><MonitorPlay aria-hidden="true"/>Streaming now in {country}</h3>
      {options.stream.length ? <Logos rows={options.stream} kind="Streaming services"/> : <p className="detail-empty">Not on a streaming service in {country} right now.</p>}
      {(options.rent.length > 0 || options.buy.length > 0) && <div className="watch-sub">
        {options.rent.length > 0 && <><h4>Rent</h4><Logos rows={options.rent} kind="Rent"/></>}
        {options.buy.length > 0 && <><h4>Buy</h4><Logos rows={options.buy} kind="Buy"/></>}
      </div>}
      {options.link && <a className="watch-link" href={options.link} target="_blank" rel="noopener noreferrer">
        All watch options for {country} <ArrowUpRight size={15} aria-hidden="true"/></a>}
      <p className="watch-credit">Availability data by JustWatch via TMDB. Checked every few hours.</p>
      {arriving.length > 0 && <div className="watch-sub watch-arriving">
        <h4>Coming to streaming</h4>
        <ul>{arriving.map(info => <li key={info.provider! + info.date}>
          <strong>{info.provider}</strong> · {formatRelease(info)}{info.label ? <span className="detail-muted"> · {info.label.toLowerCase()}</span> : null}
          {info.source.url.startsWith("https://") && info.source.url !== MOTN_ABOUT ? <> · <a className="underline" href={info.source.url} target="_blank" rel="noopener noreferrer">Open</a></> : null}
        </li>)}</ul>
        <p className="watch-credit">Scheduled additions from <a className="underline" href={MOTN_ABOUT} target="_blank" rel="noopener noreferrer">Streaming Availability API by Movie of the Night</a>. Listed, not verified.</p>
      </div>}
    </div>
    {film && <div className="watch-block">
      <h3 className="watch-title"><Clapperboard aria-hidden="true"/>Coming to digital</h3>
      {digitalSoon ? <p><strong>{formatRelease(digital!)}</strong><br/><span className="detail-muted">Digital release listed on TMDB for {country}. {arriving.length
          ? "TMDB does not name the platform; see “Coming to streaming” for scheduled services."
          : "Platform not announced; this can mean rental, not subscription."}</span></p>
        : <p className="detail-empty">No upcoming digital date listed for {country}.</p>}
    </div>}
    {film && <div className="watch-block">
      <h3 className="watch-title"><Ticket aria-hidden="true"/>Cinemas</h3>
      {inCinemas ? <p><strong>In cinemas since {formatRelease(theatrical!, "short")}</strong><br/><span className="detail-muted">TMDB listing for {country}; check local showtimes.</span></p>
        : cinemaSoon ? <p><strong>{formatRelease(theatrical!)}</strong><br/><span className="detail-muted">Cinema date listed on TMDB for {country}.</span></p>
        : <p className="detail-empty">No current or upcoming cinema run listed for {country}.</p>}
    </div>}
    {!any && !inCinemas && !cinemaSoon && !digitalSoon && !arriving.length && <p className="watch-none"><Tv aria-hidden="true"/>Not currently available to watch in {country} according to TMDB and JustWatch.</p>}
  </div>;
}

function shift(date: string, days: number) {
  return new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
}

export function VideoGrid({videos}: {videos: Video[]}) {
  if (!videos.length) return null;
  return <ul className="video-grid">{videos.map(video => <li key={video.key}>
    <a href={"https://www.youtube.com/watch?v=" + video.key} target="_blank" rel="noopener noreferrer" className="video-card"
      aria-label={`${video.name || video.type} on YouTube (opens in new tab)`}>
      <span className="video-thumb"><Image src={`https://i.ytimg.com/vi/${video.key}/hqdefault.jpg`} alt="" fill unoptimized sizes="20rem"/>
        <span className="video-play" aria-hidden="true"><Play size={18} fill="currentColor"/></span></span>
      <span className="video-name">{video.name || video.type}</span>
      <span className="video-type">{video.type}</span>
    </a>
  </li>)}</ul>;
}

export function Facts({rows}: {rows: [string, React.ReactNode][]}) {
  const shown = rows.filter(([, value]) => value !== null && value !== undefined && value !== "" && !(Array.isArray(value) && !value.length));
  return <dl className="facts">{shown.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}
