"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Bookmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Release, Title } from "@/lib/public/domain";

const key = "nextdrop:watchlist";
type Saved = Title & {region:string; seen:string|null};
function subscribe(listener: () => void) {
  window.addEventListener("storage",listener);
  window.addEventListener(key,listener);
  return () => {
    window.removeEventListener("storage",listener);
    window.removeEventListener(key,listener);
  };
}
function snapshot() {
  try {return localStorage.getItem(key) ?? "[]";} catch {return "[]";}
}
function useSaved() {
  const raw = useSyncExternalStore(subscribe,snapshot,() => "[]");
  try {
    const saved: unknown = JSON.parse(raw);
    return Array.isArray(saved) ? saved.filter((row): row is Saved =>
      row && typeof row.title === "string" && /^[0-9a-f-]{36}$/i.test(row.id) &&
      /^[A-Z]{2}$/.test(row.region) && (typeof row.seen === "string" || row.seen === null)) : [];
  } catch { return []; }
}
function write(saved: Saved[]) {
  try {
    localStorage.setItem(key,JSON.stringify(saved));
    window.dispatchEvent(new Event(key));
    return true;
  } catch { return false; }
}

type Check = {fingerprint:string} | {error:true};
async function check(row: Saved, signal: AbortSignal): Promise<Check> {
  const signatures: string[] = [];
  let cursor: string | null = "0";
  try {
    while (cursor !== null) {
      const response = await fetch(`/api/titles/${row.id}?region=${row.region}&limit=50&cursor=${cursor}`,{signal});
      if (response.status === 404) return {fingerprint:"unavailable"};
      if (!response.ok) return {error:true};
      const page: {items: Release[];nextCursor:string|null} = await response.json();
      signatures.push(...page.items.map(item=>`${item.id}:${item.version}:${item.status}`));
      cursor = page.nextCursor;
    }
    return {fingerprint:signatures.sort().join("|")};
  } catch {return {error:true};}
}

export function SaveTitle({title,region}:{title:Title;region:string}) {
  const saved = useSaved();
  const active = saved.some(row=>row.id === title.id && row.region === region);
  const [error,setError] = useState(false);
  const [pending,setPending] = useState(false);
  async function toggle() {
    if (active) {
      setError(!write(saved.filter(row=>row.id !== title.id || row.region !== region)));
      return;
    }
    setPending(true);
    const row = {...title,region,seen:null};
    const result = await check(row,AbortSignal.timeout(10000));
    setError(!write([...saved,{...row,seen:"fingerprint" in result ? result.fingerprint : null}]));
    setPending(false);
  }
  return <div><Button variant="outline" aria-pressed={active} disabled={pending} onClick={toggle}>
    <Bookmark data-icon="inline-start"/>{active ? "Remove from watchlist" : "Save to watchlist"}
  </Button>{error && <p role="status">This browser could not save your watchlist.</p>}</div>;
}

function SavedRow({row,onSeen,onRemove}:{row:Saved;onSeen:(value:string)=>void;onRemove:()=>void}) {
  const [current,setCurrent] = useState<Check>();
  useEffect(()=>{
    const controller = new AbortController();
    check(row,AbortSignal.any([controller.signal,AbortSignal.timeout(10000)])).then(result=>{
      if (!controller.signal.aborted) setCurrent(result);
    });
    return ()=>controller.abort();
  },[row.id,row.region]); // eslint-disable-line react-hooks/exhaustive-deps -- Only the identity affects the request.
  const changed = current && "fingerprint" in current && row.seen !== current.fingerprint;
  return <li className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-5">
    <div>
      {current && "fingerprint" in current && current.fingerprint === "unavailable"
        ? <strong>{row.title}</strong>
        : <Link prefetch={false} className="font-semibold underline" href={`/${row.region.toLowerCase()}/titles/${row.id}`}>{row.title}</Link>}
      {changed && <p className="text-sm text-primary">{row.seen === null ? "Release information available"
        : current.fingerprint === "unavailable" ? "Regional listing is unavailable" : "Release information changed"}</p>}
      {current && "error" in current && <p className="text-sm text-muted-foreground">Could not check for changes.</p>}
    </div>
    <div className="flex flex-wrap gap-2">
      {changed && <Button variant="secondary" size="sm" onClick={()=>onSeen(current.fingerprint)}>Mark seen</Button>}
      <Button variant="outline" size="sm" onClick={onRemove} aria-label={"Remove "+row.title}>Remove</Button>
    </div>
  </li>;
}

export function Watchlist({region}:{region:string}) {
  const entries = useSaved();
  const [error,setError] = useState(false);
  const local = entries.filter(row=>row.region===region);
  if (!local.length) return <div className="py-7 text-muted-foreground">
    <p>No saved movies in this region.</p>
    <Link prefetch={false} href={"/"+region.toLowerCase()} className="mt-2 inline-block font-semibold text-primary underline">Browse the radar</Link>
  </div>;
  return <><ul>{local.map(row=><SavedRow key={row.id} row={row}
    onSeen={seen=>setError(!write(entries.map(item=>item.id===row.id && item.region===region ? {...item,seen} : item)))}
    onRemove={()=>setError(!write(entries.filter(item=>item.id!==row.id || item.region!==region)))}/>)}</ul>
    {error && <p role="status">This browser could not save your watchlist.</p>}</>;
}

export function Countdown({target}:{target:string}) {
  const [now,setNow] = useState<number>();
  useEffect(()=>{
    const refresh = ()=>setNow(Date.now());
    refresh();
    const timer = setInterval(refresh,1000);
    return ()=>clearInterval(timer);
  },[]);
  if (now === undefined) return null;
  const seconds = Math.ceil((Date.parse(target)-now)/1000);
  if (seconds <= 0) return null;
  return <span className="text-primary tabular-nums">In {Math.floor(seconds/86400)}d {Math.floor(seconds/3600)%24}h {Math.floor(seconds/60)%60}m {seconds%60}s</span>;
}
