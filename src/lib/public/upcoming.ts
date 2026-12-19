import "server-only";
import { popularUpcoming, upcomingFilm, type Upcoming } from "../sources/upcoming";

// TMDB listings move slowly: each lookup is kept per region and day for six hours per server.
const ttl = 6*3600*1000;
const cache = new Map<string,{at:number; value:Promise<unknown>}>();
const token = () => process.env.TMDB_READ_ACCESS_TOKEN ?? "";

function cached<T>(key:string, load:()=>Promise<T>) {
  const hit = cache.get(key);
  if (hit && Date.now()-hit.at < ttl) return hit.value as Promise<T>;
  const value = load();
  cache.set(key,{at:Date.now(), value});
  // A failed lookup is forgotten at once, so the next visit tries again.
  value.catch(()=>cache.delete(key));
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return value;
}

export const LISTINGS = 18;

export function upcoming(region:string, today:string) {
  return cached<Upcoming[]>("list:"+region+":"+today,()=>popularUpcoming(token(),region,today,undefined,LISTINGS));
}

export function film(region:string, today:string, id:number) {
  return cached<Upcoming|null>("film:"+id+":"+region+":"+today,()=>upcomingFilm(token(),id,region,today));
}
