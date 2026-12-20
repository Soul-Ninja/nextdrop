"use client";

import { useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { formatRelease, kindLabel, type ReleaseInfo } from "@/lib/public/release";
import { ReleaseCountdown } from "./countdown";

// Followed TMDB titles live under their own versioned key so the original watchlist of reviewed records
// ("nextdrop:watchlist") is never rewritten. Stored on this device only; nothing is sent anywhere.
export const FOLLOW_KEY = "nextdrop:follow:v1";
export type Followed = {
  type: "movie" | "tv"; id: number; title: string; poster: string | null; region: string;
  release: ReleaseInfo | null; savedAt: string;
};

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(FOLLOW_KEY, listener);
  return () => { window.removeEventListener("storage", listener); window.removeEventListener(FOLLOW_KEY, listener); };
}
const snapshot = () => { try { return localStorage.getItem(FOLLOW_KEY) ?? "[]"; } catch { return "[]"; } };

const KINDS = ["theatrical", "limited", "premiere", "digital", "physical", "tv", "air", "streaming"];
const PRECISIONS = ["time", "day", "month", "year", "unknown"];
// A stored snapshot is untrusted: only known kinds and precisions with well-formed dates are kept.
function validRelease(value: unknown) {
  if (value === null) return true;
  if (!value || typeof value !== "object") return false;
  const r = value as Record<string, unknown>;
  return KINDS.includes(r.kind as string) && PRECISIONS.includes(r.precision as string) &&
    (r.date === null || (typeof r.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.date))) &&
    (r.at === null || (typeof r.at === "string" && Number.isFinite(Date.parse(r.at)))) &&
    ["confirmed", "listed", "estimated"].includes(r.confidence as string) &&
    !!r.source && typeof (r.source as {name?: unknown}).name === "string" && (r.label === null || typeof r.label === "string");
}

export function parseFollowed(raw: string): Followed[] {
  try {
    const rows: unknown = JSON.parse(raw);
    return Array.isArray(rows) ? rows.filter((row): row is Followed => !!row && typeof row === "object" &&
      (row.type === "movie" || row.type === "tv") && Number.isInteger(row.id) && row.id > 0 &&
      typeof row.title === "string" && row.title.length <= 300 && /^[A-Z]{2}$/.test(row.region) &&
      (row.poster === null || (typeof row.poster === "string" && /^\/[\w-]+\.(jpg|jpeg|png|webp)$/.test(row.poster))) &&
      typeof row.savedAt === "string" && validRelease(row.release)) : [];
  } catch { return []; }
}

export function useFollowed() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => "[]");
  return parseFollowed(raw);
}

export function writeFollowed(rows: Followed[]) {
  try { localStorage.setItem(FOLLOW_KEY, JSON.stringify(rows)); window.dispatchEvent(new Event(FOLLOW_KEY)); return true; }
  catch { return false; }
}

export function FollowButton({item}: {item: Omit<Followed, "savedAt">}) {
  const rows = useFollowed();
  const [error, setError] = useState(false);
  const active = rows.some(row => row.type === item.type && row.id === item.id && row.region === item.region);
  function toggle() {
    const rest = rows.filter(row => !(row.type === item.type && row.id === item.id && row.region === item.region));
    setError(!writeFollowed(active ? rest : [...rest, {...item, savedAt: new Date().toISOString()}]));
  }
  return <>
    <button type="button" className={"pill " + (active ? "pill-on" : "pill-line")} aria-pressed={active} onClick={toggle}>
      {active ? <BookmarkCheck size={17} aria-hidden="true"/> : <Bookmark size={17} aria-hidden="true"/>}
      {active ? "In watchlist" : "Add to watchlist"}
    </button>
    {error && <p role="status" className="detail-muted">This browser could not save your watchlist.</p>}
  </>;
}

// Followed titles for one country, soonest release first. Release snapshots are what the title page showed
// when it was saved; opening the title shows the latest TMDB data.
export function FollowedList({region, zone, today}: {region: string; zone: string; today: string}) {
  const rows = useFollowed().filter(row => row.region === region);
  const [error, setError] = useState(false);
  const all = useFollowed();
  if (!rows.length) return <p className="detail-empty follow-empty">Nothing followed yet. Use “Add to watchlist” on any movie or series page.</p>;
  const key = (row: Followed) => row.release?.date ?? "9999-12-31";
  return <>
    <ul className="follow-list">{[...rows].sort((a, b) => key(a).localeCompare(key(b))).map(row => <li key={row.type + row.id} className="follow-row">
      <Link href={`/${region.toLowerCase()}/${row.type}/${row.id}`} className="follow-poster" aria-label={row.title}>
        {row.poster ? <Image src={"https://image.tmdb.org/t/p/w185" + row.poster} alt="" fill unoptimized sizes="4.5rem"/> : null}
      </Link>
      <div className="follow-copy">
        <Link href={`/${region.toLowerCase()}/${row.type}/${row.id}`} className="follow-name">{row.title}</Link>
        <span className="follow-meta">{row.type === "tv" ? "Series" : "Movie"}{row.release ? ` · ${kindLabel[row.release.kind]}${row.release.label ? " · " + row.release.label : ""} · ${formatRelease(row.release, "short")}` : " · Date to be announced"}</span>
      </div>
      <div className="follow-when">{row.release && <ReleaseCountdown info={row.release} today={today} zone={zone} size="sm" note={false}/>}
        <button type="button" className="follow-remove" onClick={() => setError(!writeFollowed(all.filter(item => !(item.type === row.type && item.id === row.id && item.region === row.region))))}
          aria-label={"Remove " + row.title}>Remove</button></div>
    </li>)}</ul>
    {error && <p role="status" className="detail-muted">This browser could not save your watchlist.</p>}
  </>;
}

// Homepage preview: the next few followed releases for this country, soonest first.
export function WatchlistPreview({region, zone, today}: {region: string; zone: string; today: string}) {
  const rows = useFollowed().filter(row => row.region === region);
  const slug = region.toLowerCase();
  if (!rows.length) return <p className="preview-empty">Follow a movie or series with <strong>Add to watchlist</strong> and its countdown appears here. Saved on this device only.</p>;
  const upcoming = [...rows].sort((a, b) => (a.release?.date ?? "9999").localeCompare(b.release?.date ?? "9999")).slice(0, 6);
  return <ul className="preview-list">{upcoming.map(row => <li key={row.type + row.id}>
    <Link href={`/${slug}/${row.type}/${row.id}`} className="preview-card">
      <span className="preview-poster">{row.poster ? <Image src={"https://image.tmdb.org/t/p/w154" + row.poster} alt="" fill unoptimized sizes="3.5rem"/> : null}</span>
      <span className="preview-copy"><span className="preview-name">{row.title}</span>
        <span className="preview-meta">{row.release ? `${kindLabel[row.release.kind]} · ${formatRelease(row.release, "short")}` : "Date to be announced"}</span></span>
      {row.release && <ReleaseCountdown info={row.release} today={today} zone={zone} size="sm" note={false}/>}
    </Link>
  </li>)}</ul>;
}
