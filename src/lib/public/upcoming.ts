import "server-only";
import { popularUpcoming, type Upcoming } from "../sources/upcoming";

// TMDB popularity moves slowly; one lookup per region and day, refreshed every six hours per server.
const ttl = 6*3600*1000;
const cache = new Map<string,{at:number; films:Promise<Upcoming[]>}>();

export function upcoming(region:string, today:string) {
  const key = region+":"+today;
  const hit = cache.get(key);
  if (hit && Date.now()-hit.at < ttl) return hit.films;
  const films = popularUpcoming(process.env.TMDB_READ_ACCESS_TOKEN ?? "",region,today);
  cache.set(key,{at:Date.now(), films});
  // A failed lookup is forgotten at once, so the next visit tries again; the page shows its plain hero meanwhile.
  films.catch(()=>cache.delete(key));
  if (cache.size > 200) cache.delete(cache.keys().next().value!);
  return films;
}
