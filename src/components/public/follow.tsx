"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { Bookmark, Heart } from "lucide-react";
import { formatRelease, kindLabel, type ReleaseInfo } from "@/lib/public/release";
import { ReleaseCountdown } from "./countdown";
import { placeTitle, sameTitle, STATUSES, statusLabel, type Followed, type Status } from "@/lib/public/library";
export { type Followed } from "@/lib/public/library";

// Followed TMDB titles live under their own versioned key so the original watchlist of reviewed records
// ("nextdrop:watchlist") is never rewritten. Stored on this device only; nothing is sent anywhere.
export const FOLLOW_KEY = "nextdrop:follow:v1";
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
      typeof row.savedAt === "string" && validRelease(row.release))
      .map(row => ({...row, status: STATUSES.includes(row.status) ? row.status : "plan", fav: row.fav === true,
        movedAt: typeof row.movedAt === "string" ? row.movedAt : undefined})) : [];
  } catch { return []; }
}

export function useFollowed() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => "[]");
  // Parse only when the stored text changes: a fresh array on every render makes effects that depend on it re-run forever.
  return useMemo(() => parseFollowed(raw), [raw]);
}

export function writeFollowed(rows: Followed[]) {
  try { localStorage.setItem(FOLLOW_KEY, JSON.stringify(rows)); window.dispatchEvent(new Event(FOLLOW_KEY)); return true; }
  catch { return false; }
}

// Add to the library, then file it: plan, watching or watched, and a Top pick heart. A native select keeps it
// keyboard- and screen-reader-friendly on every device.
export function FollowButton({item}: {item: Omit<Followed, "savedAt" | "status" | "fav" | "movedAt">}) {
  const rows = useFollowed();
  const [error, setError] = useState(false);
  const entry = rows.find(row => sameTitle(row, item) && row.region === item.region);
  const save = (change: Parameters<typeof placeTitle>[2]) => setError(!writeFollowed(placeTitle(rows, item, change)));
  return <>
    {!entry ? <button type="button" className="pill pill-line" onClick={() => save({status: "plan"})}>
      <Bookmark size={17} aria-hidden="true"/>Add to watchlist</button>
    : <span className="shelf-control">
      <label className="shelf-select pill pill-on"><span className="sr-only">In your library as</span>
        <select value={entry.status} onChange={event => save(event.target.value === "remove" ? "remove" : {status: event.target.value as Status})}>
          {STATUSES.map(status => <option key={status} value={status}>{statusLabel[status]}</option>)}
          <option value="remove">Remove from library</option>
        </select></label>
      <button type="button" className={"shelf-fav" + (entry.fav ? " shelf-fav-on" : "")} aria-pressed={entry.fav} onClick={() => save({fav: !entry.fav})}
        title={entry.fav ? "Top pick" : "Mark as a Top pick"}>
        <Heart size={18} aria-hidden="true" fill={entry.fav ? "currentColor" : "none"}/><span className="sr-only">Top pick</span></button>
    </span>}
    {error && <p role="status" className="detail-muted">This browser could not save your watchlist.</p>}
  </>;
}

type Fresh = {type: "movie" | "tv"; id: number; cinema: ReleaseInfo | null; digital: ReleaseInfo | null; next: ReleaseInfo | null; arriving: ReleaseInfo | null;
  streaming: {name: string; logo: string | null}[]; genres?: string[]; rating?: number | null};
type Shelf = "all" | Status | "top";
const shelfLabel: Record<Shelf, string> = {all: "Everything", plan: statusLabel.plan, watching: statusLabel.watching, watched: statusLabel.watched, top: "Top picks"};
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
          [s.cinema, s.digital, s.next, s.arriving ?? null].every(validRelease) && Array.isArray(s.streaming))
          .map(s => ({...s, genres: Array.isArray(s.genres) ? s.genres.filter((x): x is string => typeof x === "string").slice(0, 3) : [],
            rating: typeof s.rating === "number" && s.rating > 0 && s.rating <= 10 ? s.rating : null})) : []}))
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
  const [shelf, setShelf] = useState<Shelf>("all");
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

  if (!rows.length) return <p className="detail-empty follow-empty">Your library is empty. Use “Add to watchlist” on any movie or series page, then file it as Plan to watch, Watching or Watched, and heart your Top picks.</p>;

  const isCinema = (row: Followed) => row.type === "movie" && !!(latest(row)?.cinema ?? (["theatrical", "limited"].includes(row.release?.kind ?? "") && row.release));
  const isOtt = (row: Followed) => row.type === "movie" && !!(latest(row)?.digital || latest(row)?.arriving || latest(row)?.streaming.length ||
    ["digital", "streaming"].includes(row.release?.kind ?? ""));
  const onShelf = (row: Followed) => shelf === "all" || (shelf === "top" ? row.fav : row.status === shelf);
  const shelfCounts = Object.fromEntries((Object.keys(shelfLabel) as Shelf[]).map(key =>
    [key, rows.filter(row => key === "all" || (key === "top" ? row.fav : row.status === key)).length])) as Record<Shelf, number>;
  const inShelf = rows.filter(onShelf);
  const shown = inShelf.filter(row => view === "all" || (view === "tv" ? row.type === "tv" : view === "cinema" ? isCinema(row) : isOtt(row)));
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
  const counts: Record<View, number> = {all: inShelf.length, cinema: inShelf.filter(isCinema).length, ott: inShelf.filter(isOtt).length, tv: inShelf.filter(r => r.type === "tv").length};
  const move = (row: Followed, change: Parameters<typeof placeTitle>[2]) => setError(!writeFollowed(placeTitle(all, row, change)));
  const labels: Record<View, string> = {all: "All", cinema: "Cinemas", ott: "OTT", tv: "Series"};

  return <>
    <nav className="ott-filter list-tabs shelf-tabs" aria-label="Library shelves">
      {(Object.keys(shelfLabel) as Shelf[]).map(key => <button key={key} type="button" className="ott-chip" aria-current={shelf === key ? "page" : undefined}
        onClick={() => setShelf(key)}>{key === "top" && <Heart size={14} aria-hidden="true" fill="currentColor"/>}{shelfLabel[key]}<span className="chip-count">{shelfCounts[key]}</span></button>)}
    </nav>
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
    {!sorted.length ? <p className="detail-empty follow-empty">{shelf === "top" ? "No Top picks yet. Tap the heart on anything you love; Top picks shape your recommendations most."
      : shelf === "all" ? "No titles in this view." : `Nothing in ${shelfLabel[shelf]} yet. Move a title here with its shelf menu.`}</p> :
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
          {(f?.genres?.length || f?.rating) ? <span className="follow-meta follow-facts">{[f.genres?.slice(0, 3).join(", "), f.rating ? "★ " + f.rating.toFixed(1) : ""].filter(Boolean).join(" · ")}</span> : null}
          {lines.length > 0 && <dl className="follow-dates">{lines.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl>}
          {row.type === "movie" && f && !f.cinema && !f.digital && !f.arriving && !f.streaming.length && <span className="follow-meta">No {new Intl.DisplayNames(["en"], {type: "region"}).of(region)} dates listed on TMDB yet.</span>}
        </div>
        <div className="follow-when">{next && <ReleaseCountdown info={next} today={today} zone={zone} size="sm" note={false}/>}
          <span className="shelf-control shelf-compact">
            <label className="shelf-select pill pill-line pill-sm"><span className="sr-only">Shelf for {row.title}</span>
              <select value={row.status} onChange={event => move(row, event.target.value === "remove" ? "remove" : {status: event.target.value as Status})}>
                {STATUSES.map(status => <option key={status} value={status}>{statusLabel[status]}</option>)}
                <option value="remove">Remove from library</option>
              </select></label>
            <button type="button" className={"shelf-fav" + (row.fav ? " shelf-fav-on" : "")} aria-pressed={row.fav} onClick={() => move(row, {fav: !row.fav})}
              title={row.fav ? "Top pick" : "Mark as a Top pick"}><Heart size={17} aria-hidden="true" fill={row.fav ? "currentColor" : "none"}/>
              <span className="sr-only">Top pick: {row.title}</span></button>
          </span></div>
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
