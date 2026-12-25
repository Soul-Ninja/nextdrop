"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { useFollowed } from "./follow";
import type { Followed } from "@/lib/public/library";

type Pick = {type: "movie" | "tv"; id: number; title: string; poster: string | null; year: string; rating: number; reason: string; gem: boolean};
type Section = {id: string; title: string; items: Pick[]};
type Answer = {sections: Section[]; need: number};

// The library, once per title (the strongest shelf wins if it was saved for several countries), as the server expects it.
function libraryOf(rows: Followed[]) {
  const rank = (r: Followed) => r.fav ? 3 : r.status === "watched" ? 2 : r.status === "watching" ? 1 : 0;
  const best = new Map<string, Followed>();
  for (const row of rows) { const k = row.type + ":" + row.id; if (!best.has(k) || rank(row) > rank(best.get(k)!)) best.set(k, row); }
  return [...best.values()].map(r => ({type: r.type, id: r.id, status: r.status, fav: r.fav}));
}

const valid = (data: unknown): data is Answer => !!data && typeof data === "object" && Array.isArray((data as Answer).sections) &&
  (data as Answer).sections.every(s => typeof s.title === "string" && Array.isArray(s.items) && s.items.every(p =>
    (p.type === "movie" || p.type === "tv") && Number.isInteger(p.id) && typeof p.title === "string" && typeof p.reason === "string" &&
    (p.poster === null || (typeof p.poster === "string" && /^\/[\w-]+\.(jpg|jpeg|png|webp)$/.test(p.poster)))));

// Recommendations from this site's server, built from the library sent in a POST body (not stored). The answer
// is kept for the session so moving between pages does not ask again until the library changes.
function useRecommendations(rows: Followed[]) {
  const items = useMemo(() => libraryOf(rows), [rows]);
  const key = JSON.stringify([...items].sort((a, b) => (a.type + a.id).localeCompare(b.type + b.id)));
  const [state, setState] = useState<{key: string; answer: Answer | null; failed: boolean}>({key: "", answer: null, failed: false});
  // Keyed on the library's content only, so a re-render with the same titles never asks again.
  useEffect(() => {
    const items: ReturnType<typeof libraryOf> = JSON.parse(key);
    if (!items.length) return;
    const abort = new AbortController();
    const load = async (): Promise<Answer> => {
      try { const memo: unknown = JSON.parse(sessionStorage.getItem("nextdrop:rec:" + key) ?? "null"); if (valid(memo)) return memo; } catch { /* ask again */ }
      const reply = await fetch("/api/recommend", {method: "POST", headers: {"Content-Type": "application/json"},
        body: JSON.stringify({items: items.slice(0, 200)}), signal: abort.signal});
      if (!reply.ok) throw new Error(String(reply.status));
      const data: unknown = await reply.json();
      if (!valid(data)) throw new Error("Unexpected answer");
      try { sessionStorage.setItem("nextdrop:rec:" + key, JSON.stringify(data)); } catch { /* private mode */ }
      return data;
    };
    load().then(answer => setState({key, answer, failed: false}))
      .catch(() => { if (!abort.signal.aborted) setState({key, answer: null, failed: true}); });
    return () => abort.abort();
  }, [key]);
  return {count: items.length, ...(state.key === key ? state : {answer: null, failed: false})};
}

function PickRow({items, slug}: {items: Pick[]; slug: string}) {
  return <ul className="poster-row rec-row">{items.map(p => <li key={p.type + p.id}>
    <Link prefetch={false} href={`/${slug}/${p.type}/${p.id}`} className="rec-card" aria-label={`${p.title}${p.year ? ", " + p.year : ""}. ${p.reason}`}>
      <span className="poster-card rec-poster">
        {p.poster && <Image src={"https://image.tmdb.org/t/p/w342" + p.poster} alt="" fill unoptimized sizes="10rem"/>}
        {p.gem && <span className="poster-badge">Hidden gem</span>}
        <span className="poster-meta"><span className="poster-name">{p.title}</span>
          <span className="poster-date">{[p.year, p.type === "tv" ? "Series" : "", p.rating ? "★ " + p.rating.toFixed(1) : ""].filter(Boolean).join(" · ")}</span></span>
      </span>
      <span className="rec-reason">{p.reason}</span>
    </Link>
  </li>)}</ul>;
}

// The Watchlist page: every section the library supports, or what it needs to start.
export function Recommendations({region}: {region: string}) {
  const rows = useFollowed();
  const {count, answer, failed} = useRecommendations(rows);
  const slug = region.toLowerCase();
  if (!count) return <p className="detail-empty">Save a few titles and mark what you&apos;ve watched; recommendations build from your library.</p>;
  if (failed) return <p className="detail-empty">Recommendations could not be loaded right now. Try again in a moment.</p>;
  if (!answer) return <div className="rec-loading" role="status"><Sparkles size={16} aria-hidden="true"/>Reading your library…</div>;
  if (!answer.sections.length) return <p className="detail-empty">{answer.need > 0
    ? "Not enough to go on yet. Mark a title as Watched or a Top pick (or save a few more) and recommendations appear here."
    : "No strong matches yet. As your library grows, especially your Top picks, these get sharper."}</p>;
  return <div className="rec-sections">{answer.sections.map(s => <section key={s.id} className="rec-section" aria-labelledby={"rec-" + s.id}>
    <h3 id={"rec-" + s.id} className="rec-title">{s.title}</h3>
    <PickRow items={s.items} slug={slug}/>
  </section>)}</div>;
}

// Homepage: one row, shown only once the library has enough to say something.
export function RecommendedRow({region}: {region: string}) {
  const rows = useFollowed();
  const {answer} = useRecommendations(rows);
  const first = answer?.sections[0];
  if (!first) return null;
  const slug = region.toLowerCase();
  return <section className="home-section" aria-labelledby="for-you">
    {/* Same markup as the server-side Head in sections.tsx, which this client component cannot import. */}
    <div className="home-head"><h2 id="for-you" className="home-title">Recommended for you</h2>
      <Link prefetch={false} href={`/${slug}/watchlist#for-you-all`} className="home-link">More picks <ArrowRight size={16} aria-hidden="true"/></Link></div>
    <PickRow items={first.items} slug={slug}/>
  </section>;
}
