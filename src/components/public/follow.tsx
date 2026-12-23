"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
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

type Fresh = {type: "movie" | "tv"; id: number; cinema: ReleaseInfo | null; digital: ReleaseInfo | null; next: ReleaseInfo | null; arriving: ReleaseInfo | null;
  streaming: {name: string; logo: string | null}[]};
type View = "all" | "cinema" | "ott" | "tv";
type Sort = "date" | "added" | "title";
const same = (a: {type: string; id: number}, b: {type: string; id: number}) => a.type === b.type && a.id === b.id;
const dayOf = (info: ReleaseInfo | null | undefined) => info?.at?.slice(0, 10) ?? info?.date ?? null;

// Latest dates for followed titles from this site's server (TMDB behind it). The list is sent in a POST
// body, used for this answer only, and never stored. Failure keeps the dates saved when each was followed.
function useFresh(region: string, rows: Followed[]) {
  const ids = rows.map(row => row.type + ":" + row.id).sort().join(",");
  const [state, setState] = useState<{ids: string; fresh: Fresh[] | null; failed: boolean}>({ids: "", fresh: null, failed: false});
  useEffect(() => {
    if (!ids) return;
    const abort = new AbortController();
    const items = ids.split(",").slice(0, 60).map(key => ({type: key.split(":")[0], id: Number(key.split(":")[1])}));
    fetch("/api/follow", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({region, items}), signal: abort.signal})
      .then(reply => reply.ok ? reply.json() : Promise.reject(new Error(String(reply.status))))
      .then((data: {states?: unknown}) => setState({ids, failed: false, fresh: Array.isArray(data.states)
        ? (data.states as Fresh[]).filter(s => (s.type === "movie" || s.type === "tv") && Number.isInteger(s.id) &&
          [s.cinema, s.digital, s.next, s.arriving ?? null].every(validRelease) && Array.isArray(s.streaming)) : []}))
      .catch(() => { if (!abort.signal.aborted) setState({ids, fresh: null, failed: true}); });
    return () => abort.abort();
  }, [region, ids]);
  return state.ids === ids ? state : {ids, fresh: null, failed: false};
}

// Followed titles for one country, with cinema and digital dates apart, a type filter and a sort.
export function FollowedList({region, zone, today}: {region: string; zone: string; today: string}) {
  const all = useFollowed();
  const rows = all.filter(row => row.region === region);
  const [error, setError] = useState(false);
  const [view, setView] = useState<View>("all");
  const [sort, setSort] = useState<Sort>("date");
  const {fresh, failed} = useFresh(region, rows);
  const latest = (row: Followed) => fresh?.find(f => same(f, row));

  // Keep the saved snapshot current so the homepage preview shows the same next date.
  useEffect(() => {
    if (!fresh?.length) return;
    let changed = false;
    const next = all.map(row => {
      const f = row.region === region ? fresh.find(item => same(item, row)) : undefined;
      if (!f?.next || JSON.stringify({...f.next, checkedAt: ""}) === JSON.stringify({...row.release, checkedAt: ""})) return row;
      changed = true;
      return {...row, release: f.next};
    });
    if (changed) writeFollowed(next);
  }, [fresh, all, region]);

  if (!rows.length) return <p className="detail-empty follow-empty">Nothing followed yet. Use “Add to watchlist” on any movie or series page.</p>;

  const isCinema = (row: Followed) => row.type === "movie" && !!(latest(row)?.cinema ?? (["theatrical", "limited"].includes(row.release?.kind ?? "") && row.release));
  const isOtt = (row: Followed) => row.type === "movie" && !!(latest(row)?.digital || latest(row)?.arriving || latest(row)?.streaming.length ||
    ["digital", "streaming"].includes(row.release?.kind ?? ""));
  const shown = rows.filter(row => view === "all" || (view === "tv" ? row.type === "tv" : view === "cinema" ? isCinema(row) : isOtt(row)));
  // Upcoming soonest first, then released newest first, then titles with no date.
  const rank = (row: Followed) => {
    const date = dayOf(latest(row)?.next ?? row.release);
    return !date ? [2, ""] as const : date >= today ? [0, date] as const : [1, String(99999999 - Number(date.replaceAll("-", "")))] as const;
  };
  const sorted = [...shown].sort((a, b) => {
    if (sort === "title") return a.title.localeCompare(b.title);
    if (sort === "added") return b.savedAt.localeCompare(a.savedAt);
    const [ra, ka] = rank(a), [rb, kb] = rank(b);
    return ra - rb || ka.localeCompare(kb);
  });
  const counts: Record<View, number> = {all: rows.length, cinema: rows.filter(isCinema).length, ott: rows.filter(isOtt).length, tv: rows.filter(r => r.type === "tv").length};
  const labels: Record<View, string> = {all: "All", cinema: "Cinemas", ott: "OTT", tv: "Series"};

  return <>
    <div className="follow-tools">
      <div className="ott-filter follow-views" role="group" aria-label="Show">
        {(Object.keys(labels) as View[]).map(key => <button key={key} type="button" className="ott-chip" aria-pressed={view === key} onClick={() => setView(key)}>
          {labels[key]} <span className="chip-count">{counts[key]}</span></button>)}
      </div>
      <label className="follow-sort"><span className="filter-label">Sort</span>
        <select value={sort} onChange={event => setSort(event.target.value as Sort)} className="control">
          <option value="date">Release date</option><option value="added">Recently added</option><option value="title">Title</option>
        </select></label>
    </div>
    <p className="follow-status" role="status">{failed ? "Could not refresh dates from TMDB. Showing the dates saved when you followed each title."
      : fresh ? "Dates refreshed from TMDB just now." : "Checking for date changes…"}</p>
    {!sorted.length ? <p className="detail-empty follow-empty">No followed titles in this view.</p> :
    <ul className="follow-list">{sorted.map(row => {
      const f = latest(row);
      const next = f ? f.next ?? row.release : row.release;
      const href = `/${region.toLowerCase()}/${row.type}/${row.id}`;
      const lines: [string, string][] = [];
      if (row.type === "movie" && f) {
        if (f.cinema) lines.push(["Cinemas", formatRelease(f.cinema, "short")]);
        if (f.digital) lines.push(["Digital", formatRelease(f.digital, "short")]);
        if (f.arriving) lines.push([`Coming to ${f.arriving.provider}`, formatRelease(f.arriving, "short")]);
        if (f.streaming.length) lines.push(["Streaming now", f.streaming.slice(0, 3).map(p => p.name).join(", ")]);
      } else if (row.type === "tv" && f) {
        if (f.arriving) lines.push([`Coming to ${f.arriving.provider}`, formatRelease(f.arriving, "short")]);
        if (f.streaming.length) lines.push(["Streaming on", f.streaming.slice(0, 3).map(p => p.name).join(", ")]);
      }
      return <li key={row.type + row.id} className="follow-row">
        <Link prefetch={false} href={href} className="follow-poster" aria-label={row.title}>
          {row.poster ? <Image src={"https://image.tmdb.org/t/p/w185" + row.poster} alt="" fill unoptimized sizes="4.5rem"/> : null}
        </Link>
        <div className="follow-copy">
          <Link prefetch={false} href={href} className="follow-name">{row.title}</Link>
          <span className="follow-meta">{row.type === "tv" ? "Series" : "Movie"}{next ? ` · ${kindLabel[next.kind]}${next.label ? " · " + next.label : ""} · ${formatRelease(next, "short")}` : " · Date to be announced"}</span>
          {lines.length > 0 && <dl className="follow-dates">{lines.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl>}
          {row.type === "movie" && f && !f.cinema && !f.digital && !f.arriving && !f.streaming.length && <span className="follow-meta">No {new Intl.DisplayNames(["en"], {type: "region"}).of(region)} dates listed on TMDB yet.</span>}
        </div>
        <div className="follow-when">{next && <ReleaseCountdown info={next} today={today} zone={zone} size="sm" note={false}/>}
          <button type="button" className="follow-remove" onClick={() => setError(!writeFollowed(all.filter(item => !(item.type === row.type && item.id === row.id && item.region === row.region))))}
            aria-label={"Remove " + row.title}>Remove</button></div>
      </li>;
    })}</ul>}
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
    <Link prefetch={false} href={`/${slug}/${row.type}/${row.id}`} className="preview-card">
      <span className="preview-poster">{row.poster ? <Image src={"https://image.tmdb.org/t/p/w154" + row.poster} alt="" fill unoptimized sizes="3.5rem"/> : null}</span>
      <span className="preview-copy"><span className="preview-name">{row.title}</span>
        <span className="preview-meta">{row.release ? `${kindLabel[row.release.kind]} · ${formatRelease(row.release, "short")}` : "Date to be announced"}</span></span>
      {row.release && <ReleaseCountdown info={row.release} today={today} zone={zone} size="sm" note={false}/>}
    </Link>
  </li>)}</ul>;
}
