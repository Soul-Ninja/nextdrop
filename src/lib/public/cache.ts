import "server-only";

// TMDB data moves slowly: each lookup is kept for six hours per server instance, keyed by region and day
// where it matters. Failures are forgotten at once so the next visit retries.
const ttl = 6*3600*1000;
const cache = new Map<string,{at:number; value:Promise<unknown>}>();

export function cached<T>(key:string, load:()=>Promise<T>, maxAge = ttl) {
  const hit = cache.get(key);
  if (hit && Date.now()-hit.at < maxAge) return hit.value as Promise<T>;
  const value = load();
  cache.set(key,{at:Date.now(), value});
  value.catch(()=>cache.delete(key));
  if (cache.size > 2000) cache.delete(cache.keys().next().value!);
  return value;
}

export const tmdbToken = () => process.env.TMDB_READ_ACCESS_TOKEN ?? "";
