import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { isPerson, type FeedCard, type PersonHit } from "@/lib/sources/catalog";
import { art } from "./title-parts";
import { SaveToggle } from "./follow";

// Shared pieces of the full-list pages (Trending, Theatres, OTT, Search).

export function ListHead({title, children}: {title: string; children?: React.ReactNode}) {
  return <header className="list-head">
    <h1 className="list-title">{title}</h1>
    {children}
  </header>;
}

// Links that switch a view; the current one is marked for assistive tech and styled from that.
export function Tabs({label, items}: {label: string; items: {href: string; label: string; on: boolean}[]}) {
  return <nav className="ott-filter list-tabs" aria-label={label}>{items.map(item =>
    <Link prefetch={false} key={item.href} href={item.href} className="ott-chip" aria-current={item.on ? "page" : undefined}>{item.label}</Link>)}</nav>;
}

const yearOf = (card: FeedCard) => (card.release_date ?? card.first_air_date ?? "").slice(0, 4);

export function ResultGrid({items, slug, ranked = 0}: {items: (FeedCard | PersonHit)[]; slug: string; ranked?: number}) {
  return <ol className="listing-grid">{items.map((item, i) => {
    if (isPerson(item)) return <li key={"p" + item.id}>
      <Link prefetch={false} href={`/${slug}/person/${item.id}`} className="poster-card person-card" aria-label={`${item.name}, ${item.known_for_department || "person"}`}>
        {item.profile_path ? <Image src={art("w342", item.profile_path)} alt="" fill unoptimized sizes="11rem"/>
          : <span className="person-initials" aria-hidden="true">{item.name.split(" ").map(part => part[0]).slice(0, 2).join("")}</span>}
        <span className="poster-badge">Person</span>
        <span className="poster-meta"><span className="poster-name">{item.name}</span>
          <span className="poster-date">{[item.known_for_department, item.known_for.map(k => k.title ?? k.name).filter(Boolean)[0]].filter(Boolean).join(" · ")}</span></span>
      </Link>
    </li>;
    const tv = item.media_type === "tv";
    const name = (item.title ?? item.name)!;
    const year = yearOf(item);
    const rank = ranked ? ranked + i : 0;
    return <li key={(tv ? "tv" : "m") + item.id}>
      <Link prefetch={false} href={`/${slug}/${tv ? "tv" : "movie"}/${item.id}`} className="poster-card"
        aria-label={`${rank ? rank + ". " : ""}${name}${tv ? ", series" : ", movie"}${year ? ", " + year : ""}`}>
        {item.poster_path ? <Image src={art("w342", item.poster_path)} alt="" fill unoptimized sizes="11rem"/>
          : <span className="person-initials" aria-hidden="true">{name.slice(0, 1)}</span>}
        <span className="poster-badge">{rank ? `#${rank} · ` : ""}{tv ? "Series" : "Movie"}</span>
        <span className="poster-meta"><span className="poster-name">{name}</span>
          <span className="poster-date">{[year, item.vote_count >= 20 && item.vote_average ? "★ " + item.vote_average.toFixed(1) : ""].filter(Boolean).join(" · ")}</span></span>
      </Link>
      <SaveToggle item={{type: tv ? "tv" : "movie", id: item.id, title: name, poster: item.poster_path ?? null, region: slug.toUpperCase(), release: null}}/>
    </li>;
  })}</ol>;
}

// The top three of a ranked list as wide artwork cards: #1 large with its synopsis, #2 and #3 stacked beside it.
export function TrendLead({items, slug}: {items: FeedCard[]; slug: string}) {
  return <ol className="trend-lead">{items.map((item, i) => {
    const tv = item.media_type === "tv";
    const name = (item.title ?? item.name)!;
    const year = yearOf(item);
    const picture = item.backdrop_path ?? item.poster_path;
    const facts = [tv ? "Series" : "Movie", year, item.vote_count >= 20 && item.vote_average ? "★ " + item.vote_average.toFixed(1) : ""].filter(Boolean);
    return <li key={(tv ? "tv" : "m") + item.id}>
      <Link prefetch={false} href={`/${slug}/${tv ? "tv" : "movie"}/${item.id}`} className="trend-card"
        aria-label={`${i + 1}. ${name}, ${facts.join(", ")}`}>
        {picture && <Image src={art(i === 0 ? "w1280" : "w780", picture)} alt="" fill unoptimized priority={i === 0}
          sizes={i === 0 ? "(max-width: 700px) 100vw, 60vw" : "(max-width: 700px) 100vw, 30vw"}/>}
        <span className="trend-rank" aria-hidden="true">{i + 1}</span>
        <span className="trend-body">
          <span className="trend-facts">{facts.join(" · ")}</span>
          <span className="trend-name">{name}</span>
          {i === 0 && item.overview && <span className="trend-over">{item.overview}</span>}
        </span>
      </Link>
    </li>;
  })}</ol>;
}

export function Pager({page, pages, href}: {page: number; pages: number; href: (page: number) => string}) {
  if (pages <= 1) return null;
  return <nav className="pager" aria-label="Pages">
    {page > 1 ? <Link prefetch={false} href={href(page - 1)} className="pill pill-line pill-sm" rel="prev"><ChevronLeft size={16} aria-hidden="true"/>Previous</Link> : <span/>}
    <span className="pager-count">Page {page} of {pages}</span>
    {page < pages ? <Link prefetch={false} href={href(page + 1)} className="pill pill-line pill-sm" rel="next">Next<ChevronRight size={16} aria-hidden="true"/></Link> : <span/>}
  </nav>;
}

// Builds a link to the same page with some query values changed; empty values are dropped and the page resets.
export function linker(base: string, current: Record<string, string | number | string[] | null>) {
  return (changes: Record<string, string | number | string[] | null>) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries<string | number | string[] | null>({...current, page: null, ...changes}))
      if (Array.isArray(value)) for (const each of value) query.append(key, each);
      else if (value !== null && value !== "" && !(key === "page" && value === 1)) query.set(key, String(value));
    const text = query.toString();
    return text ? `${base}?${text}` : base;
  };
}
