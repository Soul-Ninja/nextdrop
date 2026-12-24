"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Globe2, Search } from "lucide-react";
import { chooseRegion } from "@/app/region-actions";

// Header search: a plain GET form to the search page, so it works before scripts load. "/" focuses it.
export function HeaderSearch({root}: {root: string}) {
  const input = useRef<HTMLInputElement>(null);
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
  return <form action={root + "/search"} method="get" role="search" className="head-search">
    <Search aria-hidden="true" size={16}/>
    {/* 1.3M+: TMDB's dated catalogue summed by date range on 24 Dec 2026 (1,092,065 movies, 209,013 series); it only grows. */}
    <label className="sr-only" htmlFor="head-q">Search movies, series and people</label>
    <input ref={input} id="head-q" name="q" type="search" maxLength={100} placeholder="Search 1.3M+ movies & series" autoComplete="off"/>
    <kbd aria-hidden="true">/</kbd>
  </form>;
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
