"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowLeft, ArrowRight, Play } from "lucide-react";
import type { Upcoming } from "@/lib/sources/upcoming";
import type { ReleaseInfo } from "@/lib/public/release";
import { ReleaseCountdown } from "./countdown";
import { FollowButton } from "./follow";

const ROTATE_MS = 14_000;
const art = (size:string, path:string) => "https://image.tmdb.org/t/p/"+size+path;
const names = new Intl.DisplayNames(["en"],{type:"region"});
const longDate = new Intl.DateTimeFormat("en-GB",{timeZone:"UTC",weekday:"short",day:"numeric",month:"long",year:"numeric"});
const shortDate = new Intl.DateTimeFormat("en-GB",{timeZone:"UTC",day:"numeric",month:"short"});

// The server and first render assume reduced motion, so nothing rotates before the browser says otherwise.
const REDUCE = "(prefers-reduced-motion: reduce)";
const subscribe = (change:()=>void) => {
  const query = window.matchMedia(REDUCE);
  query.addEventListener("change",change);
  return () => query.removeEventListener("change",change);
};
const useReducedMotion = () => useSyncExternalStore(subscribe,()=>window.matchMedia(REDUCE).matches,()=>true);

export function Hero({films,today,region,windowLabel,zone="Asia/Kolkata"}:{films:Upcoming[];today:string;region:string;windowLabel:string;zone?:string}) {
  const country = names.of(region) ?? region;
  const [index,setIndex] = useState(0);
  const [held,setHeld] = useState(false);
  const [moved,setMoved] = useState(false);
  const [status,setStatus] = useState("");
  const reduced = useReducedMotion();
  const count = films.length;
  const rotating = count > 1 && !reduced && !held;

  useEffect(()=>{
    if (!rotating) return;
    const timer = setTimeout(()=>{ setMoved(true); setIndex(n=>(n+1)%count); },ROTATE_MS);
    return ()=>clearTimeout(timer);
  },[rotating,index,count]);

  const rail = <div className="marquee-rail"><h1>{country} <span>release radar</span></h1></div>;

  if (!count) return <section className="marquee marquee-plain" aria-label={country+" release radar"}>
    <div className="marquee-panel">
      <div className="marquee-copy">
        <p className="marquee-title" aria-hidden="true">Coming<br/>soon</p>
        <p className="tally-line">Theatrical, digital and subscription releases · {windowLabel}</p>
        <div className="marquee-actions">
          <a className="pill pill-red" href="#weekly">This week <ArrowDown size={17} aria-hidden="true"/></a>
          <a className="pill pill-line" href="#updates">Latest updates</a>
        </div>
      </div>
      {rail}
    </div>
  </section>;

  const i = index % count;
  const film = films[i];
  const release: ReleaseInfo = {kind: film.limited ? "limited" : "theatrical", region: film.country, date: film.date, at: null,
    precision: "day", confidence: "listed", provider: null, label: null, source: {name: "TMDB", url: film.source}, checkedAt: today};
  const where = names.of(film.country) ?? film.country;
  const go = (to:number) => {
    const n = (to+count)%count;
    setMoved(true);
    setIndex(n);
    setStatus((n+1)+" of "+count+": "+films[n].title);
  };
  const enter = moved ? " enter" : "";

  return <section className="marquee" aria-roledescription="carousel" aria-label="Popular upcoming films"
    onMouseEnter={()=>setHeld(true)} onMouseLeave={()=>setHeld(false)}
    onFocus={()=>setHeld(true)} onBlur={event=>{ if (!event.currentTarget.contains(event.relatedTarget as Node|null)) setHeld(false); }}>
    <div className="marquee-panel">
      {film.backdrop && <Image key={"art-"+film.id} src={art("w1280",film.backdrop)} alt="" fill unoptimized
        priority={i===0} sizes="100vw" className={"marquee-art"+enter}/>}
      <div key={"copy-"+film.id} className={"marquee-copy"+enter} role="group" aria-roledescription="slide"
        aria-label={(i+1)+" of "+count}>
        <h2 className="marquee-title">{film.title}</h2>
        {film.genres.length > 0 && <p className="marquee-genres">{film.genres.join(" · ")}</p>}
        <ReleaseCountdown info={release} today={today} zone={zone} note={false}/>
        <p className="tally-line">
          {film.limited ? "Limited cinema release" : "In cinemas"} · {where} · <time dateTime={film.date}>{longDate.format(new Date(film.date))}</time>
        </p>
        <p className="tally-note">
          {film.regional ? "" : "No "+country+" date listed yet · "}Date listed on TMDB, time not announced
        </p>
        {film.overview && <p className="marquee-overview">{film.overview}</p>}
        <div className="marquee-actions">
          {film.trailer && <a className="pill pill-red" href={"https://www.youtube.com/watch?v="+film.trailer} target="_blank"
            rel="noopener noreferrer" aria-label={"Watch the official "+film.title+" trailer on YouTube (opens in new tab)"}>
            <Play size={16} fill="currentColor" aria-hidden="true"/> Watch trailer</a>}
          <Link className="pill pill-line" href={"/"+region.toLowerCase()+"/movie/"+film.id}>Explore <ArrowRight size={17} aria-hidden="true"/></Link>
          <FollowButton item={{type: "movie", id: film.id, title: film.title, poster: film.poster, region, release}}/>
        </div>
      </div>

      {count > 1 && <div className="marquee-deck">
        <div className="deck-head">
          <p className="deck-title">Up next</p>
          <div className="deck-arrows">
            <button type="button" className="round" aria-label="Previous film" onClick={()=>go(i-1)}><ArrowLeft size={18}/></button>
            <button type="button" className="round" aria-label="Next film" onClick={()=>go(i+1)}><ArrowRight size={18}/></button>
          </div>
        </div>
        <ul className="deck-cards">
          {films.map((item,n)=><li key={item.id}>
            <button type="button" className="poster-card" aria-current={n===i ? "true" : undefined}
              aria-label={"Show "+item.title} onClick={()=>go(n)}>
              {item.poster && <Image src={art("w342",item.poster)} alt="" fill unoptimized sizes="12rem"/>}
              <span className="poster-meta"><span className="poster-name">{item.title}</span>
                <span className="poster-date">{shortDate.format(new Date(item.date))} · {item.country}</span></span>
            </button>
          </li>)}
        </ul>
      </div>}
      {rail}
    </div>
    <p className="sr-only" aria-live="polite">{status}</p>
  </section>;
}
