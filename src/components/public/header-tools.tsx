"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, ChevronDown, Globe2, Search } from "lucide-react";
import { chooseRegion } from "@/app/region-actions";
import type { Suggestion } from "@/lib/public/suggest";

// Header search: a plain GET form to the search page, so it works before scripts load. "/" focuses it.
// While typing, a short list of ranked matches opens under it (see lib/public/suggest.ts); Enter on a
// highlighted match opens that page, Enter otherwise searches as before.
export function HeaderSearch({root}: {root: string}) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [value, setValue] = useState("");
  const [items, setItems] = useState<Suggestion[]>([]);
  const [shownFor, setShownFor] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const memo = useRef(new Map<string, Suggestion[]>());
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey || target.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      event.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const typed = value.trim();
  useEffect(() => {
    if (typed.length < 2) return;
    const key = typed.toLowerCase();
    const known = memo.current.get(key);
    const show = (list: Suggestion[]) => { setItems(list); setShownFor(typed); setActive(-1); };
    if (known) { const id = setTimeout(() => show(known), 0); return () => clearTimeout(id); }
    // A short pause between keystrokes before asking; a newer keystroke cancels the older request.
    const abort = new AbortController();
    const id = setTimeout(async () => {
      try {
        const reply = await fetch("/api/suggest?q=" + encodeURIComponent(typed), {signal: abort.signal});
        if (!reply.ok) return;
        const list = ((await reply.json()) as {items?: Suggestion[]}).items ?? [];
        memo.current.set(key, list);
        show(list);
      } catch { /* aborted or offline: the form still searches */ }
    }, 140);
    return () => { clearTimeout(id); abort.abort(); };
  }, [typed]);

  const list = typed.length >= 2 && shownFor ? items : [];
  const visible = open && typed.length >= 2;
  const hrefOf = (item: Suggestion) => `${root}/${item.kind}/${item.id}`;
  const allHref = `${root}/search?q=${encodeURIComponent(typed)}`;
  const count = list.length + 1; // the matches, then "All results"
  const go = (href: string) => { setOpen(false); input.current?.blur(); router.push(href); };
  const onKey = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!visible) { if (event.key === "ArrowDown" && typed.length >= 2) setOpen(true); return; }
    if (event.key === "ArrowDown") { event.preventDefault(); setActive(i => (i + 1) % count); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setActive(i => (i <= 0 ? count : i) - 1); }
    else if (event.key === "Escape") { event.preventDefault(); setOpen(false); setActive(-1); }
    else if (event.key === "Enter" && active >= 0) { event.preventDefault(); go(active < list.length ? hrefOf(list[active]) : allHref); }
  };

  return <form action={root + "/search"} method="get" role="search" className="head-search" data-open={visible || undefined}
    onSubmit={() => setOpen(false)}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false); }}>
    <Search aria-hidden="true" size={16}/>
    {/* 1.3M+: TMDB's dated catalogue summed by date range on 24 Dec 2026 (1,092,065 movies, 209,013 series); it only grows. */}
    <label className="sr-only" htmlFor="head-q">Search movies, series and people</label>
    <input ref={input} id="head-q" name="q" type="search" maxLength={100} placeholder="Search 1.3M+ movies & series" autoComplete="off"
      spellCheck={false} value={value} onChange={event => { setValue(event.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey}
      role="combobox" aria-expanded={visible} aria-controls="head-suggest" aria-autocomplete="list"
      aria-activedescendant={visible && active >= 0 ? `head-s-${active}` : undefined}/>
    <kbd aria-hidden="true">/</kbd>
    {visible && <div className="suggest" onPointerDown={event => event.preventDefault()}>
      <ul id="head-suggest" role="listbox" aria-label="Suggestions">
        {list.map((item, i) => <li key={item.kind + item.id}>
          <Link prefetch={false} href={hrefOf(item)} id={`head-s-${i}`} role="option" aria-selected={i === active} tabIndex={-1}
            className="suggest-item" data-kind={item.kind} onPointerMove={() => setActive(i)} onClick={() => setOpen(false)}>
            <span className="suggest-art">{item.image
              ? <Image src={"https://image.tmdb.org/t/p/w92" + item.image} alt="" fill unoptimized sizes="2.4rem"/>
              : <span aria-hidden="true">{item.name.slice(0, 1)}</span>}</span>
            <span className="suggest-copy"><span className="suggest-name"><Highlight text={item.name} typed={typed}/></span>
              <span className="suggest-detail">{item.detail}</span></span>
          </Link>
        </li>)}
        <li><Link prefetch={false} href={allHref} id={`head-s-${list.length}`} role="option" aria-selected={active === list.length} tabIndex={-1}
          className="suggest-all" onPointerMove={() => setActive(list.length)} onClick={() => setOpen(false)}>
          <Search aria-hidden="true" size={15}/>All results for “{typed}”<ArrowRight aria-hidden="true" size={15}/></Link></li>
      </ul>
    </div>}
  </form>;
}

// Bolds the part of a name that matches what was typed, where it appears as written.
function Highlight({text, typed}: {text: string; typed: string}) {
  const at = text.toLowerCase().indexOf(typed.toLowerCase());
  if (at < 0) return <>{text}</>;
  return <>{text.slice(0, at)}<mark>{text.slice(at, at + typed.length)}</mark>{text.slice(at + typed.length)}</>;
}

// Country picker: a searchable list in a popover. Without scripts, the native select in <noscript> does the job.
export function RegionPicker({region, countries}: {region: string; countries: {id: string; name: string}[]}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const picked = useRef<HTMLInputElement>(null);
  const current = countries.find(c => c.id === region);
  const sorted = useMemo(() => {
    const collator = new Intl.Collator("en", {sensitivity: "base"});
    return [...countries].sort((a, b) => collator.compare(a.name, b.name));
  }, [countries]);
  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    const found = term ? sorted.filter(c => c.name.toLowerCase().includes(term) || c.id.toLowerCase() === term)
      : sorted.filter(c => c.id !== region);
    // Names that start with the search come first: "in" finds India before Argentina.
    return term ? [...found.filter(c => c.name.toLowerCase().startsWith(term)), ...found.filter(c => !c.name.toLowerCase().startsWith(term))]
      : current ? [current, ...found] : found;
  }, [sorted, query, region, current]);

  const close = (focus = true) => { setOpen(false); setQuery(""); if (focus) button.current?.focus(); };
  const choose = (id: string) => {
    if (id === region) return close();
    picked.current!.value = id;
    setOpen(false);
    form.current?.requestSubmit();
  };

  useEffect(() => {
    if (!open) return;
    field.current?.focus();
    const away = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) close(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  useEffect(() => { list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({block: "nearest"}); }, [active]);

  const onKey = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") { event.preventDefault(); close(); }
    else if (event.key === "ArrowDown") { event.preventDefault(); setActive(i => Math.min(i + 1, matches.length - 1)); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setActive(i => Math.max(i - 1, 0)); }
    else if (event.key === "Home" && !query) { event.preventDefault(); setActive(0); }
    else if (event.key === "End" && !query) { event.preventDefault(); setActive(matches.length - 1); }
    else if (event.key === "Enter") { event.preventDefault(); if (matches[active]) choose(matches[active].id); }
    else if (event.key === "Tab") close(false);
  };

  return <div className="region" ref={root} data-open={open || undefined}>
    <form ref={form} action={chooseRegion} hidden><input ref={picked} type="hidden" name="region" defaultValue={region}/></form>
    <button ref={button} type="button" className="region-trigger" aria-haspopup="dialog" aria-expanded={open}
      aria-label={`Country: ${current?.name ?? region}. Change country`} onClick={() => { if (open) return close(); setActive(0); setOpen(true); }}>
      <Globe2 aria-hidden="true" className="region-globe"/>
      <span className="region-name">{current?.name ?? region}</span>
      <ChevronDown aria-hidden="true" className="region-chevron"/>
    </button>
    {open && <div className="region-panel" role="dialog" aria-label="Choose your country" onKeyDown={onKey}>
      <label className="region-search">
        <Search aria-hidden="true" size={15}/>
        <span className="sr-only">Find a country</span>
        <input ref={field} type="text" value={query} onChange={event => { setQuery(event.target.value); setActive(0); list.current?.scrollTo({top: 0}); }} placeholder="Find a country"
          role="combobox" aria-expanded="true" aria-controls="region-list" aria-autocomplete="list"
          aria-activedescendant={matches[active] ? `region-${matches[active].id}` : undefined} autoComplete="off" spellCheck={false}/>
      </label>
      {matches.length ? <ul ref={list} id="region-list" role="listbox" aria-label="Countries" className="region-list">
        {matches.map((c, i) => <li key={c.id} id={`region-${c.id}`} role="option" aria-selected={c.id === region} data-index={i}
          data-active={i === active || undefined} onPointerMove={() => setActive(i)} onClick={() => choose(c.id)}>
          <span className="region-code">{c.id}</span>
          <span className="region-label">{c.name}</span>
          {c.id === region && <Check aria-hidden="true" size={16} className="region-check"/>}
        </li>)}
      </ul> : <p className="region-empty">No country matches “{query.trim()}”.</p>}
    </div>}
    <noscript>
      <form action={chooseRegion} className="region-form">
        <select aria-label="Country" name="region" defaultValue={region} className="region-select">
          {sorted.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <button type="submit" className="pill pill-line pill-sm">Apply</button>
      </form>
    </noscript>
  </div>;
}
