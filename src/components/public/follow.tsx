"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { Bookmark, BookmarkCheck, BookmarkPlus, ChevronLeft, ChevronRight, Heart } from "lucide-react";
import { formatRelease, kindLabel, type ReleaseInfo } from "@/lib/public/release";
import { ReleaseCountdown } from "./countdown";
import { Dropdown, type Option } from "./dropdown";
import { pageWindow, placeTitle, sameTitle, STATUSES, statusLabel, type Followed, type Status } from "@/lib/public/library";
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

// Shelf choices for the dropdown, with removal set apart at the end.
const shelfOptions: Option[] = [...STATUSES.map(status => ({value: status, label: statusLabel[status]})), {value: "remove", label: "Remove from library", danger: true}];

// Add to the library, then file it: plan, watching or watched, and a Top pick heart.
export function FollowButton({item}: {item: Omit<Followed, "savedAt" | "status" | "fav" | "movedAt">}) {
  const rows = useFollowed();
  const [error, setError] = useState(false);
  const entry = rows.find(row => sameTitle(row, item) && row.region === item.region);
  const save = (change: Parameters<typeof placeTitle>[2]) => setError(!writeFollowed(placeTitle(rows, item, change)));
  return <>
    {!entry ? <button type="button" className="pill pill-line" onClick={() => save({status: "plan"})}>
      <Bookmark size={17} aria-hidden="true"/>Add to watchlist</button>
    : <span className="shelf-control">
      <span className="shelf-select"><Dropdown label="In your library as" triggerClass="pill pill-on" options={shelfOptions} value={entry.status}
        onChange={next => save(next === "remove" ? "remove" : {status: next as Status})}/></span>
      <button type="button" className={"shelf-fav" + (entry.fav ? " shelf-fav-on" : "")} aria-pressed={entry.fav} onClick={() => save({fav: !entry.fav})}
        title={entry.fav ? "Top pick" : "Mark as a Top pick"}>
        <Heart size={18} aria-hidden="true" fill={entry.fav ? "currentColor" : "none"}/><span className="sr-only">Top pick</span></button>
    </span>}
    {error && <p role="status" className="detail-muted">This browser could not save your watchlist.</p>}
  </>;
}

// A small save button for poster cards: adds to "Plan to watch", or removes when already saved.
export function SaveToggle({item}: {item: Omit<Followed, "savedAt" | "status" | "fav" | "movedAt">}) {
  const rows = useFollowed();
  const saved = rows.some(row => sameTitle(row, item) && row.region === item.region);
  const [failed, setFailed] = useState(false);
  return <button type="button" className="save-toggle" aria-pressed={saved} data-failed={failed || undefined}
    aria-label={saved ? `Remove ${item.title} from your watchlist` : `Save ${item.title} to your watchlist`}
    title={failed ? "This browser could not save your watchlist" : saved ? "Saved · tap to remove" : "Save to watchlist"}
    onClick={() => setFailed(!writeFollowed(placeTitle(rows, item, saved ? "remove" : {status: "plan"})))}>
    {saved ? <BookmarkCheck size={18} aria-hidden="true" fill="currentColor"/> : <BookmarkPlus size={18} aria-hidden="true"/>}
  </button>;
}

type Fresh = {type: "movie" | "tv"; id: number; cinema: ReleaseInfo | null; digital: ReleaseInfo | null; next: ReleaseInfo | null; arriving: ReleaseInfo | null;
  streaming: {name: string; logo: string | null}[]; genres?: string[]; rating?: number | null; year?: string};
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
            rating: typeof s.rating === "number" && s.rating > 0 && s.rating <= 10 ? s.rating : null,
            year: typeof s.year === "string" && /^\d{4}$/.test(s.year) ? s.year : undefined})) : []}))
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
  const [page, setPage] = useState(1);
  const top = useRef<HTMLElement>(null);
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

  if (!rows.length) return <p className="detail-empty follow-empty">Your library is empty. Tap the bookmark on any poster in Search or Trending, or use “Add to watchlist” on a movie or series page. Then file each title as Plan to watch, Watching or Watched, and heart your Top picks.</p>;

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
  // Pages of PAGE titles; changing shelf, view or sort starts again at page 1. Removing titles never strands you past the end.
  const pages = Math.max(1, Math.ceil(sorted.length / PAGE));
  const current = Math.min(page, pages);
  const visible = sorted.slice((current - 1) * PAGE, current * PAGE);
  const goTo = (next: number) => { setPage(next); top.current?.scrollIntoView({block: "start", behavior: "smooth"}); };
  const country = new Intl.DisplayNames(["en"], {type: "region"}).of(region);

  return <>
    <nav ref={top} className="ott-filter list-tabs shelf-tabs" aria-label="Library shelves">
      {(Object.keys(shelfLabel) as Shelf[]).map(key => <button key={key} type="button" className="ott-chip" aria-current={shelf === key ? "page" : undefined}
        onClick={() => { setShelf(key); setPage(1); }}>{key === "top" && <Heart size={14} aria-hidden="true" fill="currentColor"/>}{shelfLabel[key]}<span className="chip-count">{shelfCounts[key]}</span></button>)}
    </nav>
    <div className="follow-tools">
      <div className="ott-filter follow-views" role="group" aria-label="Show">
        {(Object.keys(labels) as View[]).map(key => <button key={key} type="button" className="ott-chip" aria-pressed={view === key} onClick={() => { setView(key); setPage(1); }}>
          {labels[key]} <span className="chip-count">{counts[key]}</span></button>)}
      </div>
      <div className="follow-sort"><span className="filter-label" aria-hidden="true">Sort</span>
        <Dropdown label="Sort" align="right" value={sort} onChange={next => { setSort(next as Sort); setPage(1); }}
          options={[{value: "date", label: "Release date"}, {value: "added", label: "Recently added"}, {value: "title", label: "Title"}]}/></div>
    </div>
    <p className="follow-status" role="status">{failed ? "Could not refresh dates. Showing the dates saved when you followed each title."
      : fresh ? `${sorted.length} ${sorted.length === 1 ? "title" : "titles"}${pages > 1 ? ` · page ${current} of ${pages}` : ""} · dates refreshed just now`
      : "Checking for date changes…"}</p>
    {!sorted.length ? <p className="detail-empty follow-empty">{shelf === "top" ? "No Top picks yet. Tap the heart on anything you love; Top picks shape your recommendations most."
      : shelf === "all" ? "No titles in this view." : `Nothing in ${shelfLabel[shelf]} yet. Move a title here with its shelf menu.`}</p> :
    <ul className="lib-grid">{visible.map(row => {
      const f = latest(row);
      const next = f ? f.next ?? row.release : row.release;
      const upcoming = !!next && (dayOf(next) ?? "") >= today;
      const href = `/${region.toLowerCase()}/${row.type}/${row.id}`;
      const facts = [f?.year, f?.genres?.[0], f?.rating ? "★ " + f.rating.toFixed(1) : ""].filter(Boolean).join(" · ");
      // One line on where it is, soonest news first; the title page has the full breakdown.
      const where = f?.arriving ? `Coming to ${f.arriving.provider} · ${formatRelease(f.arriving, "short")}`
        : f?.streaming.length ? `On ${f.streaming[0].name}${f.streaming.length > 1 ? ` +${f.streaming.length - 1}` : ""}`
        : upcoming && next ? `${kindLabel[next.kind]} · ${formatRelease(next, "short")}`
        : f && row.type === "movie" && !f.cinema && !f.digital ? `No ${country} dates yet` : "";
      return <li key={row.type + row.id} className="lib-card">
        <div className="lib-art">
          <Link prefetch={false} href={href} className="poster-card lib-poster" aria-label={row.title}>
            {row.poster && <Image src={"https://image.tmdb.org/t/p/w342" + row.poster} alt="" fill unoptimized sizes="(max-width: 560px) 45vw, 11rem"/>}
          </Link>
          {upcoming && next && <span className="lib-chip"><ReleaseCountdown info={next} today={today} zone={zone} size="sm" note={false}/></span>}
          <button type="button" className={"shelf-fav lib-fav" + (row.fav ? " shelf-fav-on" : "")} aria-pressed={row.fav} onClick={() => move(row, {fav: !row.fav})}
            title={row.fav ? "Top pick" : "Mark as a Top pick"}><Heart size={16} aria-hidden="true" fill={row.fav ? "currentColor" : "none"}/>
            <span className="sr-only">Top pick: {row.title}</span></button>
        </div>
        <Link prefetch={false} href={href} className="lib-name">{row.title}</Link>
        <span className="lib-facts">{facts || (row.type === "tv" ? "Series" : "Movie")}</span>
        {/* Always present (blank when there is no news) so every card in a row keeps its shelf button on the same line. */}
        <span className="lib-where" aria-hidden={!where || undefined}>{where || "\u00a0"}</span>
        <Dropdown label={`Shelf for ${row.title}`} triggerClass="pill pill-line pill-sm lib-shelf" options={shelfOptions} value={row.status}
          onChange={nextShelf => move(row, nextShelf === "remove" ? "remove" : {status: nextShelf as Status})}/>
      </li>;
    })}</ul>}
    {pages > 1 && <LibraryPager page={current} pages={pages} onPage={goTo}/>}
    {error && <p role="status" className="detail-muted">This browser could not save your watchlist.</p>}
  </>;
}

const PAGE = 24;
function LibraryPager({page, pages, onPage}: {page: number; pages: number; onPage: (page: number) => void}) {
  return <nav className="lib-pager" aria-label="Library pages">
    <button type="button" className="lib-page lib-step" onClick={() => onPage(page - 1)} disabled={page === 1} aria-label="Previous page"><ChevronLeft size={17} aria-hidden="true"/></button>
    {pageWindow(page, pages).map(n => <button key={n} type="button" className="lib-page" aria-current={n === page ? "page" : undefined} onClick={() => onPage(n)}
      aria-label={`Page ${n}`}>{n}</button>)}
    <button type="button" className="lib-page lib-step" onClick={() => onPage(page + 1)} disabled={page === pages} aria-label="Next page"><ChevronRight size={17} aria-hidden="true"/></button>
  </nav>;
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
