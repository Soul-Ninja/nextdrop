import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { FeedCard } from "@/lib/sources/catalog";
import type { Dated } from "@/lib/public/feeds";
import { dateGroup, formatDay, kindLabel } from "@/lib/public/release";
import { ReleaseCountdown } from "./countdown";
import { art } from "./title-parts";

const titleOf = (card: FeedCard) => (card.title ?? card.name)!;
const yearOf = (card: FeedCard) => (card.release_date ?? card.first_air_date ?? "").slice(0, 4);
const href = (slug: string, card: FeedCard) => `/${slug}/${card.media_type === "tv" ? "tv" : "movie"}/${card.id}`;
const MONTH = new Intl.DateTimeFormat("en-GB", {timeZone: "UTC", month: "short"});
const MONTH_LONG = new Intl.DateTimeFormat("en-GB", {timeZone: "UTC", month: "long", year: "numeric"});

export function Head({id, title, link}: {id: string; title: string; link?: {href: string; label: string}}) {
  return <div className="home-head">
    <h2 id={id} className="home-title">{title}</h2>
    {link && <Link prefetch={false} href={link.href} className="home-link">{link.label} <ArrowRight size={16} aria-hidden="true"/></Link>}
  </div>;
}

// Ranked posters: the rank is information (today's TMDB order), so it is shown large.
export function TrendingRow({items, slug}: {items: FeedCard[]; slug: string}) {
  return <ol className="rank-row">{items.map((item, i) => <li key={item.media_type + "" + item.id} className="rank-item">
    <span className="rank-num" aria-hidden="true">{i + 1}</span>
    <Link prefetch={false} href={href(slug, item)} className="poster-card rank-card" aria-label={`${i + 1}. ${titleOf(item)}${item.media_type === "tv" ? ", series" : ", movie"}${yearOf(item) ? ", " + yearOf(item) : ""}`}>
      <Image src={art("w342", item.poster_path!)} alt="" fill unoptimized sizes="10rem"/>
      <span className="poster-badge">{item.media_type === "tv" ? "Series" : "Movie"}</span>
      <span className="poster-meta"><span className="poster-name">{titleOf(item)}</span>
        <span className="poster-date">{[yearOf(item), item.vote_count && item.vote_count >= 20 && item.vote_average ? "★ " + item.vote_average.toFixed(1) : ""].filter(Boolean).join(" · ")}</span></span>
    </Link>
  </li>)}</ol>;
}

// A dated schedule, grouped by month, soonest first.
export function Schedule({rows, slug, today, zone}: {rows: Dated[]; slug: string; today: string; zone: string}) {
  const months = new Map<string, Dated[]>();
  for (const row of rows) { const key = row.release.date!.slice(0, 7); months.set(key, [...(months.get(key) ?? []), row]); }
  return <div className="schedule">{[...months].map(([month, list]) => <section key={month} id={"m-" + month} className="schedule-month" aria-label={MONTH_LONG.format(new Date(month + "-01"))}>
    <h3 className="schedule-label">{MONTH_LONG.format(new Date(month + "-01"))}</h3>
    <ul>{list.map(({card, release}) => <li key={card.id}>
      <Link prefetch={false} href={href(slug, card)} className="schedule-row">
        <span className="schedule-date" aria-hidden="true"><b>{release.date!.slice(8, 10)}</b><small>{MONTH.format(new Date(release.date!))}</small></span>
        <span className="schedule-poster">{card.poster_path && <Image src={art("w154", card.poster_path)} alt="" fill unoptimized sizes="3.5rem"/>}</span>
        <span className="schedule-copy"><span className="schedule-name">{titleOf(card)}</span>
          <span className="schedule-meta">{kindLabel[release.kind]} · {formatDay(release.date)} · listed</span></span>
        <ReleaseCountdown info={release} today={today} zone={zone} size="sm" note={false}/>
      </Link>
    </li>)}</ul>
  </section>)}</div>;
}

// One row of month cards for the next cinema months: the count of films listed, a fan of posters, the first
// date's countdown and the lead titles. Each card opens that month on the Theatres page.
export function MonthRow({rows, slug, today, zone}: {rows: Dated[]; slug: string; today: string; zone: string}) {
  const months = new Map<string, Dated[]>();
  for (const row of [...rows].sort((a, b) => a.release.date!.localeCompare(b.release.date!))) {
    const key = row.release.date!.slice(0, 7);
    months.set(key, [...(months.get(key) ?? []), row]);
  }
  return <ul className="month-row">{[...months].slice(0, 6).map(([month, list]) => {
    const first = list[0];
    const name = new Intl.DateTimeFormat("en-GB", {timeZone: "UTC", month: "long"}).format(new Date(month + "-01"));
    return <li key={month}>
      <Link prefetch={false} href={`/${slug}/theatres#m-${month}`} className="month-card" aria-label={`${MONTH_LONG.format(new Date(month + "-01"))}: ${list.length} ${list.length === 1 ? "film" : "films"} listed, first ${titleOf(first.card)} on ${formatDay(first.release.date)}`}>
        <span className="month-head"><span className="month-name">{name}<small>{month.slice(0, 4)}</small></span>
          <span className="month-count"><b>{list.length}</b> {list.length === 1 ? "film" : "films"}</span></span>
        <span className="month-fan" aria-hidden="true">{list.slice(0, 5).map((row, i) => row.card.poster_path &&
          <span key={row.card.id} className="month-poster" style={{"--i": i} as React.CSSProperties}>
            <Image src={art("w154", row.card.poster_path)} alt="" fill unoptimized sizes="4.5rem"/></span>)}</span>
        <span className="month-next"><span className="month-first">{titleOf(first.card)}<small>{formatDay(first.release.date)}</small></span>
          <ReleaseCountdown info={first.release} today={today} zone={zone} size="sm" note={false}/></span>
        {list.length > 1 && <span className="month-titles">{list.slice(1, 4).map(row => titleOf(row.card)).join(" · ")}</span>}
      </Link>
    </li>;
  })}</ul>;
}

// Wide backdrop cards for digital arrivals; the platform is named only when a source names it.
export function DigitalStrip({rows, slug, today, zone, grid = false}: {rows: Dated[]; slug: string; today: string; zone: string; grid?: boolean}) {
  return <ul className={grid ? "wide-grid" : "wide-row"}>{rows.map(({card, release, watch}) => <li key={card.id}>
    <Link prefetch={false} href={href(slug, card)} className="wide-card">
      <span className="wide-art">{(card.backdrop_path || card.poster_path) && <Image src={art("w780", (card.backdrop_path ?? card.poster_path)!)} alt="" fill unoptimized sizes="22rem"/>}
        <span className="wide-chip"><ReleaseCountdown info={release} today={today} zone={zone} size="sm" note={false}/></span></span>
      <span className="wide-name">{titleOf(card)}</span>
      <span className="wide-meta">{release.kind === "streaming" ? release.label ?? "Streaming" : kindLabel[release.kind]} · {formatDay(release.date)}</span>
      <span className={"wide-platform" + (release.provider ? " wide-named" : "")}>{release.provider ? `Coming to ${release.provider}`
        : watch.stream[0] ? `Streams on ${watch.stream[0].name} now` : "Platform not announced"}</span>
    </Link>
  </li>)}</ul>;
}

// The same cards under date headings (Today, Tomorrow, Next 7 days, then by month), each with its count.
export function DatedGroups({rows, slug, today, zone}: {rows: Dated[]; slug: string; today: string; zone: string}) {
  const groups = new Map<string, Dated[]>();
  for (const row of rows) {
    const key = dateGroup(row.release, today);
    groups.set(key, [...groups.get(key) ?? [], row]);
  }
  return <div className="date-groups">{[...groups].map(([label, list], i) => <section key={label} className="date-group" aria-labelledby={`dg-${i}`}>
    <h2 id={`dg-${i}`} className="date-group-title">{label}<span>{list.length}<span className="sr-only"> {list.length === 1 ? "title" : "titles"}</span></span></h2>
    <DigitalStrip rows={list} slug={slug} today={today} zone={zone} grid/>
  </section>)}</div>;
}

// Recent releases with where they can be watched right now in this country.
export function RecentRow({rows, slug, country, grid = false}: {rows: Dated[]; slug: string; country: string; grid?: boolean}) {
  return <ul className={grid ? "listing-grid recent-row" : "poster-row recent-row"}>{rows.map(({card, release, watch}) => {
    const where = watch.stream.length ? watch.stream.slice(0, 3) : [];
    const label = where.length ? "" : release.kind === "digital" ? (watch.rent.length || watch.buy.length ? "Rent or buy" : "Digital release")
      : "In cinemas";
    return <li key={card.id}>
      <Link prefetch={false} href={href(slug, card)} className="poster-card" aria-label={`${titleOf(card)}, released ${formatDay(release.date)}${where.length ? ", streaming on " + where.map(p => p.name).join(", ") : ", " + label} in ${country}`}>
        <Image src={art("w342", card.poster_path!)} alt="" fill unoptimized sizes="10rem"/>
        <span className="poster-meta"><span className="poster-name">{titleOf(card)}</span>
          <span className="poster-date">{formatDay(release.date)}</span>
          <span className="avail">{where.length ? where.map(p => p.logo
            ? <Image key={p.id} src={art("w92", p.logo)} alt={p.name} title={p.name} width={22} height={22} unoptimized className="avail-logo"/>
            : <span key={p.id} className="avail-text">{p.name}</span>) : <span className="avail-text">{label}</span>}</span></span>
      </Link>
    </li>;
  })}</ul>;
}

export function PlatformTiles({items, slug}: {items: {id: number; name: string; logo: string | null}[]; slug: string}) {
  return <ul className="platform-tiles">{items.map(p => <li key={p.id}>
    <Link prefetch={false} href={`/${slug}/platforms/${p.id}`} className="platform-tile">
      {p.logo ? <Image src={art("w154", p.logo)} alt="" width={56} height={56} unoptimized className="platform-logo"/> : <span className="platform-logo" aria-hidden="true"/>}
      <span className="platform-name">{p.name}</span>
    </Link>
  </li>)}</ul>;
}
