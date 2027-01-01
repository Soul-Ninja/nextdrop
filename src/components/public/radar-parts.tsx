import Image from "next/image";
import Link from "next/link";
import { releaseDate, statusLabel, typeLabel, type Release, type Update } from "@/lib/public/domain";
import { art } from "./title-parts";

// Release-database rows (reviewed records) in the homepage's own language: posters, day columns, quiet labels.
const tmdbOf = (row: Release) => row.tmdb_id ? Number(row.tmdb_id) : null;
const hrefOf = (slug: string, row: Release) => tmdbOf(row) ? `/${slug}/movie/${tmdbOf(row)}` : `/${slug}/titles/${row.title_id}`;
const DAY = new Intl.DateTimeFormat("en-GB", {timeZone: "UTC", weekday: "short"});
const MON = new Intl.DateTimeFormat("en-GB", {timeZone: "UTC", month: "short"});
const kind = (row: Release) => row.release_type === "theatrical" ? "Cinemas" : typeLabel[row.release_type] ?? row.release_type;

function Poster({row, posters, size}: {row: Release; posters: Map<number, string>; size: string}) {
  const path = tmdbOf(row) ? posters.get(tmdbOf(row)!) : undefined;
  return path ? <Image src={art("w185", path)} alt="" fill unoptimized sizes={size}/>
    : <span className="wk-initial" aria-hidden="true">{row.title.slice(0, 1)}</span>;
}

const SHOWN = 4; // per day before the rest fold away

// Seven day columns from today; each release sits under its day. Rows without a single day go below.
export function WeekStrip({rows, posters, slug, from, today}: {rows: Release[]; posters: Map<number, string>; slug: string; from: string; today: string}) {
  const days = Array.from({length: 7}, (_, i) => new Date(Date.parse(from) + i * 86_400_000).toISOString().slice(0, 10));
  const onDay = (day: string) => rows.filter(r => r.precision === "day" && r.date_start === day);
  const item = (row: Release) => <li key={row.id}>
    <Link prefetch={false} href={hrefOf(slug, row)} className="wk-item">
      <span className="wk-poster"><Poster row={row} posters={posters} size="3rem"/></span>
      <span className="wk-copy"><span className="wk-name">{row.title}</span>
        <span className="wk-meta">{kind(row)} · {statusLabel[row.status]}</span></span>
    </Link>
  </li>;
  const loose = rows.filter(r => !(r.precision === "day" && r.date_start && days.includes(r.date_start)));
  return <>
    <ol className="wk-strip">{days.map(day => {
      const list = onDay(day);
      const date = new Date(day);
      return <li key={day} className={"wk-day" + (day === today ? " wk-today" : "") + (list.length ? "" : " wk-empty")} aria-label={`${DAY.format(date)} ${date.getUTCDate()} ${MON.format(date)}: ${list.length} ${list.length === 1 ? "release" : "releases"}`}>
        <span className="wk-date" aria-hidden="true"><small>{day === today ? "Today" : DAY.format(date)}</small><b>{date.getUTCDate()}</b><small>{MON.format(date)}</small></span>
        {list.length ? <>
          <ul className="wk-list">{list.slice(0, SHOWN).map(item)}</ul>
          {list.length > SHOWN && <details className="wk-more"><summary>+{list.length - SHOWN} more</summary>
            <ul className="wk-list">{list.slice(SHOWN).map(item)}</ul></details>}
        </> : <span className="wk-none">No releases</span>}
      </li>;
    })}</ol>
    {loose.length > 0 && <ul className="wk-loose">{loose.map(row => <li key={row.id}>
      <Link prefetch={false} href={hrefOf(slug, row)}>{row.title}</Link> · {kind(row)} · {releaseDate(row)}</li>)}</ul>}
  </>;
}

export function UpdateList({rows, posters, slug, zone}: {rows: Update[]; posters: Map<number, string>; slug: string; zone: string}) {
  // The day the change was published, in the country's own time zone, written like every other date.
  const when = new Intl.DateTimeFormat("en-GB", {timeZone: zone, day: "numeric", month: "short", year: "numeric"});
  return <ul className="upd-list">{rows.map(row => <li key={row.update_id}>
    <Link prefetch={false} href={hrefOf(slug, row)} className="upd-card">
      <span className="upd-poster"><Poster row={row} posters={posters} size="3.2rem"/></span>
      <span className="upd-copy"><span className="upd-name">{row.title}</span>
        <span className="upd-meta">{kind(row)} · {statusLabel[row.status]} · {releaseDate(row)}</span>
        <span className="upd-when">Updated {when.format(new Date(row.updated_at))}</span></span>
    </Link>
  </li>)}</ul>;
}
