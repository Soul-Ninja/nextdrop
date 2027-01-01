"use client";

import { useState } from "react";
import { Dropdown } from "./dropdown";
import type { Filters } from "@/lib/public/filters";
import { genresFor } from "@/lib/public/suggest";

type Genre = {id: number; name: string};
const types = [{value: "all", label: "Everything"}, {value: "movie", label: "Movies"}, {value: "tv", label: "Series"}, {value: "person", label: "People"}];

// Type and Genre pickers for the search form: the genre list follows the chosen type before the form is sent.
export function TypeGenre({type, genre, movie, tv}: {type: Filters["type"]; genre: number | null; movie: Genre[]; tv: Genre[]}) {
  const [kind, setKind] = useState(type);
  const [picked, setPicked] = useState(String(genre ?? ""));
  const list = genresFor(kind, movie, tv);
  const choose = (value: string) => {
    const next = value as Filters["type"];
    setKind(next);
    if (!genresFor(next, movie, tv).some(g => String(g.id) === picked)) setPicked("");
  };
  return <>
    <label><span className="filter-label">Type</span>
      <Dropdown name="type" label="Type" value={kind} onChange={choose} options={types}/></label>
    <label><span className="filter-label">Genre</span>
      <Dropdown name="genre" label="Genre" value={picked} onChange={setPicked}
        options={[{value: "", label: "Any genre"}, ...list.map(g => ({value: String(g.id), label: g.name}))]}/></label>
  </>;
}
