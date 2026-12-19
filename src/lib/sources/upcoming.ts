import { z } from "zod";
import { request, retry } from "./http";

// Popular upcoming cinema releases as TMDB lists them. These are TMDB listings, not verified NextDrop
// records: every date keeps its country and its TMDB source, and only calendar dates are kept (no times).
const day = z.iso.date().refine(value=>!value.startsWith("0000"));
const path = z.string().regex(/^\/[\w-]+\.(jpg|png)$/);
const text = z.string().trim().max(2000);

const discovered = z.object({
  page:z.literal(1),
  results:z.array(z.object({id:z.int().positive(), adult:z.boolean().optional()}).loose()).max(20),
});
const details = z.object({
  id:z.int().positive(), title:text.min(1).max(300), adult:z.boolean().optional(),
  overview:text.default(""), poster_path:path.nullable(), backdrop_path:path.nullable(),
  genres:z.array(z.object({name:text.max(60)})).max(12).default([]),
  release_dates:z.object({results:z.array(z.object({
    iso_3166_1:z.string().regex(/^[A-Z]{2}$/),
    release_dates:z.array(z.object({type:z.int().min(1).max(6), release_date:z.string()})).max(40),
  })).max(300)}),
  videos:z.object({results:z.array(z.object({
    site:z.string(), type:z.string(), official:z.boolean().optional(), key:z.string(),
  })).max(200)}).default({results:[]}),
});
export type Details = z.input<typeof details>;

export type Upcoming = {
  id:number; title:string; overview:string; genres:string[];
  poster:string|null; backdrop:string|null;
  date:string; country:string; regional:boolean; limited:boolean;
  trailer:string|null; source:string;
};

// TMDB types: 2 limited theatrical, 3 theatrical. Digital (4), physical (5) and TV (6) never count as cinema.
function cinemaDates(film:z.infer<typeof details>, country:string|null, today:string) {
  return film.release_dates.results.flatMap(entry=>
    country && entry.iso_3166_1!==country ? [] : entry.release_dates.flatMap(item=>{
      const date = item.release_date.slice(0,10);
      if (![2,3].includes(item.type) || !day.safeParse(date).success || date < today) return [];
      if (!country && item.type!==3) return [];
      return [{date,country:entry.iso_3166_1,limited:item.type===2}];
    }))
    .sort((a,b)=>a.date.localeCompare(b.date) || Number(a.limited)-Number(b.limited) || a.country.localeCompare(b.country));
}

// The visitor's own country first; otherwise the earliest wide cinema date anywhere, named by country.
export function upcomingRelease(raw:unknown, region:string, today:string): Upcoming|null {
  const parsed = details.safeParse(raw);
  if (!parsed.success || parsed.data.adult) return null;
  const film = parsed.data;
  const local = cinemaDates(film,region,today)[0];
  const pick = local ?? cinemaDates(film,null,today)[0];
  if (!pick) return null;
  const trailer = film.videos.results.find(video=>video.site==="YouTube" && video.type==="Trailer" &&
    video.official===true && /^[\w-]{11}$/.test(video.key));
  return {
    id:film.id, title:film.title, overview:film.overview, genres:film.genres.map(item=>item.name).slice(0,3),
    poster:film.poster_path, backdrop:film.backdrop_path,
    date:pick.date, country:pick.country, regional:Boolean(local), limited:pick.limited,
    trailer:trailer ? trailer.key : null, source:"https://www.themoviedb.org/movie/"+film.id+"/releases",
  };
}

function shift(date:string, days:number) {
  return new Date(Date.parse(date)+days*86400000).toISOString().slice(0,10);
}

// One film's details with its release dates and videos; null when TMDB has no future cinema date for it.
export async function upcomingFilm(token:string, id:number, region:string, today:string, read=request) {
  if (!token) throw new Error("TMDB token missing");
  const url = new URL("https://api.themoviedb.org/3/movie/"+id);
  url.search = new URLSearchParams({language:"en-US", append_to_response:"release_dates,videos"}).toString();
  // TMDB answers 404 for an unknown ID: that is "no listing" (null), not an outage.
  const response = await retry(async ()=>{
    const reply = await read(url,{Authorization:"Bearer "+token});
    return reply.status===404 ? {status:200,body:"null"} : reply;
  });
  return upcomingRelease(JSON.parse(response.body),region,today);
}

export async function popularUpcoming(token:string, region:string, today:string, read=request, limit=6) {
  if (!token) throw new Error("TMDB token missing");
  const url = new URL("https://api.themoviedb.org/3/discover/movie");
  url.search = new URLSearchParams({
    include_adult:"false", language:"en-US", sort_by:"popularity.desc", with_release_type:"2|3",
    "primary_release_date.gte":shift(today,1), "primary_release_date.lte":shift(today,400),
  }).toString();
  const page = discovered.parse(JSON.parse((await retry(()=>read(url,{Authorization:"Bearer "+token}))).body));
  const ids = page.results.filter(item=>!item.adult).map(item=>item.id).slice(0,limit+4);
  const films = await Promise.all(ids.map(id=>upcomingFilm(token,id,region,today,read).catch(()=>null)));
  // Art carries the hero and the listings; a listing without a poster stays on TMDB.
  return films.filter((film):film is Upcoming=>Boolean(film?.poster)).slice(0,limit);
}
