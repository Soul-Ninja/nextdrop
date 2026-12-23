import Image from "next/image";
import Link from "next/link";
import { releaseDate, statusLabel, typeLabel, type Release, type Update } from "@/lib/public/domain";
import { art } from "./title-parts";
import { WeekTabs, type WeekDay } from "./week-tabs";

// Release-database rows (reviewed records) in the homepage's own language: posters and quiet labels.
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

// Seven days from today as tabs over a poster row. Rows without a single day in the week are listed below.
export function WeekStrip({rows, posters, slug, from, today}: {rows: Release[]; posters: Map<number, string>; slug: string; from: string; today: string}) {
  const days: WeekDay[] = Array.from({length: 7}, (_, i) => {
    const day = new Date(Date.parse(from) + i * 86_400_000).toISOString().slice(0, 10);
    const date = new Date(day);
    return {day, weekday: DAY.format(date), date: date.getUTCDate(), month: MON.format(date), today: day === today,
      items: rows.filter(r => r.precision === "day" && r.date_start === day).map(row => {
        const path = tmdbOf(row) ? posters.get(tmdbOf(row)!) : undefined;
        return {id: row.id, title: row.title, href: hrefOf(slug, row), poster: path ? art("w342", path) : null,
          kind: kind(row), status: statusLabel[row.status] ?? row.status};
      })};
  });
  const loose = rows.filter(r => !(r.precision === "day" && r.date_start && days.some(d => d.day === r.date_start)));
  return <>
    <WeekTabs days={days}/>
    {loose.length > 0 && <ul className="wk-loose">{loose.map(row => <li key={row.id}>
      <Link href={hrefOf(slug, row)}>{row.title}</Link> · {kind(row)} · {releaseDate(row)}</li>)}</ul>}
  </>;
}

export function UpdateList({rows, posters, slug}: {rows: Update[]; posters: Map<number, string>; slug: string}) {
  return <ul className="upd-list">{rows.map(row => <li key={row.update_id}>
    <Link href={hrefOf(slug, row)} className="upd-card">
      <span className="upd-poster"><Poster row={row} posters={posters} size="3.2rem"/></span>
      <span className="upd-copy"><span className="upd-name">{row.title}</span>
        <span className="upd-meta">{kind(row)} · {statusLabel[row.status]} · {releaseDate(row)}</span>
        <span className="upd-when">Updated {new Date(row.updated_at).toISOString().slice(0, 10)}</span></span>
    </Link>
  </li>)}</ul>;
}
