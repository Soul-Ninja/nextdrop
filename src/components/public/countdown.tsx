"use client";

import { useEffect, useState } from "react";
import { confidenceLabel, countdown, dayStart, todayIn, zoneName, type ReleaseInfo } from "@/lib/public/release";

// The one countdown used everywhere. The server renders with its own "today" in the visitor's zone, then the
// browser takes over. An official time gets a clock to that moment; a listed date gets a clock to the start of
// the release day in the visitor's zone (owner decision, 23 Dec 2026), labelled so it never reads as a show time.
// Chips stay whole days.
export function ReleaseCountdown({info, today, zone = "Asia/Kolkata", size = "lg", note = true}:
  {info: ReleaseInfo; today: string; zone?: string; size?: "lg" | "sm"; note?: boolean}) {
  const [now, setNow] = useState<number | null>(null);
  const clock = info.precision === "time" || (size === "lg" && info.precision === "day");
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, clock ? 1000 : 60_000);
    return () => clearInterval(timer);
  }, [clock]);
  const day = now === null ? today : todayIn(zone, new Date(now));
  const state = countdown(info, day, now ?? Date.parse(today + "T00:00:00Z"));
  if (!state) return null;
  const sub = note ? <span className="count-note">{confidenceLabel(info)}{info.precision === "day" ? " · time not announced" : ""}</span> : null;

  if (state.mode === "released") return size === "lg" ? <div className="count"><span className="count-done">Released</span></div> : <span className="count-chip">Out now</span>;
  if (state.mode === "today") return size === "lg" ? <div className={"count count-" + size}><b className="count-word">Out today</b>{sub}</div> : <span className="count-chip count-hot">Today</span>;
  if (state.mode === "window") return size === "lg" ? <div className={"count count-" + size}><b className="count-word">Due this {info.precision === "year" ? "year" : "month"}</b>{sub}</div> : <span className="count-chip">Due soon</span>;

  const dayClock = size === "lg" && state.mode === "days" && !state.estimated;
  if (state.mode === "clock" || dayClock) {
    const target = state.mode === "clock" ? state.target : dayStart(info.date!, zone);
    const left = Math.max(0, Math.floor((target - (now ?? Date.parse(today + "T00:00:00Z"))) / 1000));
    const parts = [Math.floor(left / 86400), Math.floor(left / 3600) % 24, Math.floor(left / 60) % 60, left % 60];
    const units = ["Days", "Hrs", "Min", "Sec"];
    if (size === "sm") return <span className="count-chip count-hot" suppressHydrationWarning>{parts[0]} days {parts[1]} hrs</span>;
    return <div className="count count-lg" role="timer" aria-label={`${parts[0]} days ${parts[1]} hours to go${dayClock ? " until release day begins" : ""}`}>
      <span className="count-clock" suppressHydrationWarning>{parts.map((value, i) =>
        <span key={units[i]} className="count-cell"><b>{String(value).padStart(2, "0")}</b><small>{units[i]}</small></span>)}</span>
      {dayClock && <span className="count-basis">Until release day begins · 00:00 {zoneName(zone)}{note ? "" : " · time not announced"}</span>}
      {sub}
    </div>;
  }

  const {days, estimated} = state;
  const label = `${estimated ? "About " : ""}${days} ${days === 1 ? "day" : "days"} to go`;
  if (size === "sm") return <span className={"count-chip" + (days <= 7 ? " count-hot" : "")} aria-label={label}>{estimated ? "~" : ""}{days} {days === 1 ? "day" : "days"}</span>;
  return <div className="count count-lg" role="timer" aria-label={label}>
    <span className="count-days"><b>{estimated ? <span className="count-approx" aria-hidden="true">~</span> : null}{days}</b>
      <span className="count-unit" aria-hidden="true">{days === 1 ? "Day" : "Days"}<br/>{estimated ? "until window" : "to go"}</span></span>
    {sub}
  </div>;
}
