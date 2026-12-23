"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";

export type WeekItem = {id: string; title: string; href: string; poster: string | null; kind: string; status: string};
export type WeekDay = {day: string; weekday: string; date: number; month: string; today: boolean; items: WeekItem[]};

// This week as seven day tabs over one poster row. Picks today, or the first day with releases.
// Arrow keys move between days (roving tabindex); keyboard switches change instantly, clicks fade the row in.
export function WeekTabs({days}: {days: WeekDay[]}) {
  const first = days.findIndex(d => d.today && d.items.length);
  const [current, setCurrent] = useState(first >= 0 ? first : Math.max(0, days.findIndex(d => d.items.length)));
  const [fade, setFade] = useState(false);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const day = days[current];

  function onKey(event: React.KeyboardEvent, i: number) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    const to = event.key === "Home" ? 0 : event.key === "End" ? days.length - 1 : step ? (i + step + days.length) % days.length : -1;
    if (to < 0) return;
    event.preventDefault();
    setFade(false);
    setCurrent(to);
    tabs.current[to]?.focus();
  }

  return <div className="wt">
    <div className="wt-tabs" role="tablist" aria-label="Days this week">{days.map((d, i) =>
      <button key={d.day} ref={el => { tabs.current[i] = el; }} type="button" role="tab" id={"wt-tab-" + d.day}
        aria-selected={i === current} aria-controls="wt-panel" tabIndex={i === current ? 0 : -1}
        className={"wt-tab" + (d.items.length ? "" : " wt-quiet")} onClick={() => { setFade(true); setCurrent(i); }} onKeyDown={e => onKey(e, i)}>
        <span className="wt-weekday">{d.today ? <><i aria-hidden="true"/>Today</> : d.weekday}</span>
        <span className="wt-date">{d.date}<small>{d.month}</small></span>
        <span className="wt-count">{d.items.length ? `${d.items.length} ${d.items.length === 1 ? "release" : "releases"}` : "None"}</span>
      </button>)}
    </div>
    <div id="wt-panel" role="tabpanel" aria-labelledby={"wt-tab-" + day.day} key={day.day} className={"wt-panel" + (fade ? " wt-fade" : "")}>
      {day.items.length ? <ul className="wt-row">{day.items.map(item => <li key={item.id}>
        <Link href={item.href} className="wt-card">
          <span className="wt-poster">
            {item.poster ? <Image src={item.poster} alt="" fill unoptimized sizes="9rem"/> : <span className="wt-initial" aria-hidden="true">{item.title.slice(0, 1)}</span>}
            <span className="wt-kind">{item.kind}</span>
          </span>
          <span className="wt-name">{item.title}</span>
          <span className="wt-status">{item.status}</span>
        </Link>
      </li>)}</ul> : <p className="wt-empty">No releases listed for {day.weekday} {day.date} {day.month}.</p>}
    </div>
  </div>;
}
