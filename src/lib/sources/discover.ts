import { z } from "zod";
import { request, retry } from "./http";

const name = z.string().trim().min(1).max(500);
const movie = z.object({
  id:z.int().positive(), title:name, original_title:name,
  adult:z.literal(false), release_date:z.iso.date().refine(value=>!value.startsWith("0000")),
});
export type Movie = z.infer<typeof movie>;

export async function discoverIndia(token:string, today:string, read=request) {
  if (!token) throw new Error("TMDB token missing");
  const start = new Date(z.iso.date().parse(today));
  const day = (offset:number)=>new Date(start.getTime()+offset*86400000).toISOString().slice(0,10);
  const movies = new Map<number,Movie>();
  // Bound each window separately so popular releases cannot crowd out the current week.
  for (const [from,to] of [[0,6],[-45,-1],[7,120]]) {
    const url = new URL("https://api.themoviedb.org/3/discover/movie");
    url.search = new URLSearchParams({
      region:"IN", language:"en-US", include_adult:"false", sort_by:"popularity.desc",
      "release_date.gte":day(from), "release_date.lte":day(to), with_release_type:"2|3|4",
    }).toString();
    const response = await retry(()=>read(url,{Authorization:"Bearer "+token}));
    const page = z.object({page:z.literal(1),results:z.array(z.unknown()).max(20)}).parse(JSON.parse(response.body));
    for (const raw of page.results) {
      const parsed = movie.safeParse(raw);
      if (parsed.success && !movies.has(parsed.data.id)) movies.set(parsed.data.id,parsed.data);
    }
  }
  return [...movies.values()];
}
