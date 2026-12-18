"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Play } from "lucide-react";
import { calendarDays, type Spotlight } from "@/lib/public/spotlight";
import { Countdown } from "./watchlist";

export function Feature({movies,today,country,zone}:{movies:Spotlight[];today:string;country:string;zone:string}) {
  const [day,setDay] = useState(today);
  const [choice,choose] = useState("");
  useEffect(()=>{
    if (!movies.length) return;
    const clock = new Intl.DateTimeFormat("sv-SE",{timeZone:zone});
    const refresh = ()=>setDay(clock.format(new Date()));
    const timer = setInterval(refresh,30000);
    window.addEventListener("focus",refresh);
    return ()=>{ clearInterval(timer); window.removeEventListener("focus",refresh); };
  },[movies,zone]);
  const available = movies.filter(item=>item.date>=day);
  const index = Math.max(0,available.findIndex(item=>item.image===choice));
  const film = available[index];
  if (!film) return <section className="inner-hero">
    <h1 className="summary text-5xl">Release radar</h1>
    <p className="mt-3">Theatrical, digital and subscription releases in {country}</p>
  </section>;
  const step = (by:number)=>choose(available[(index+by+available.length)%available.length].image);
  const days = calendarDays(film.date,day);
  const date = new Intl.DateTimeFormat("en-GB",{timeZone:"UTC",day:"numeric",month:"long",year:"numeric"}).format(new Date(film.date));
  return <section className="feature" aria-label="Featured cinema releases" data-art={film.image}>
    <Image key={film.image} src={"/images/"+film.image+".png"} alt="" fill sizes="100vw" loading="eager" className="key-art"/>
    <div className="site-frame stage">
      <div className="billing">
        <h1 aria-live="polite" aria-label={film.title}><span>{film.series}</span> <strong>{film.name}</strong></h1>
        <div className="premiere">
          <div className="remaining">
            {film.target ? <><time dateTime={film.target}>{new Date(film.target).toISOString().slice(11,16)} UTC</time>
              <Countdown target={film.target}/></> :
              days===0 ? <b>Today</b> : <><b>{String(days).padStart(2,"0")}</b> <span>{days===1?"Day":"Days"}<br/>to go</span></>}
          </div>
          <div className="cinema-date">In cinemas · {country}<time dateTime={film.date}>{date}</time></div>
        </div>
        <div className="feature-links">
          <a className="play-link" href={"https://www.youtube.com/watch?v="+film.video} target="_blank" rel="noopener noreferrer"
            aria-label={"Official video from "+film.studio+" (opens in new tab)"}><Play size={16} fill="currentColor"/> Official video</a>
          <Link href={"/"+film.region.toLowerCase()+"/titles/"+film.titleId}>Timeline and sources <ArrowRight size={17}/></Link>
        </div>
      </div>
      {available.length>1 && <div className="film-picker">
        <div className="mini-posters">
          {available.map(item=><button key={item.image} type="button" onClick={()=>choose(item.image)}
            aria-pressed={item.image===film.image} aria-label={"Feature "+item.title}>
            <Image src={"/images/"+item.image+".png"} alt="" fill sizes="200px"/>
            <span>{item.name}</span>
          </button>)}
        </div>
        <div className="pager">
          <button aria-label="Previous movie" onClick={()=>step(-1)}><ArrowLeft size={20}/></button>
          <span>{String(index+1).padStart(2,"0")} <i>/</i> {String(available.length).padStart(2,"0")}</span>
          <button aria-label="Next movie" onClick={()=>step(1)}><ArrowRight size={20}/></button>
        </div>
      </div>}
    </div>
  </section>;
}
