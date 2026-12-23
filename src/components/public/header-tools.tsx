"use client";

import { useEffect, useRef } from "react";
import { Globe2, Search } from "lucide-react";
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
    <label className="sr-only" htmlFor="head-q">Search movies, series and people</label>
    <input ref={input} id="head-q" name="q" type="search" maxLength={100} placeholder="Search movies, series, people" autoComplete="off"/>
    <kbd aria-hidden="true">/</kbd>
  </form>;
}

// Country picker: choosing a country applies it at once. Without scripts, the button below does it.
export function RegionPicker({region, countries}: {region: string; countries: {id: string; name: string}[]}) {
  return <form action={chooseRegion} className="region-form">
    <Globe2 aria-hidden="true" className="region-globe"/>
    <select aria-label="Country" name="region" defaultValue={region} className="region-select"
      onChange={event => event.currentTarget.form?.requestSubmit()}>
      {countries.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
    <noscript><button type="submit" className="pill pill-line pill-sm">Apply</button></noscript>
  </form>;
}
