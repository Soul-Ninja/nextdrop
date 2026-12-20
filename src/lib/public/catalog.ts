import "server-only";
import { movieDetails, personDetails, seriesDetails } from "../sources/catalog";
import { cached, tmdbToken } from "./cache";

// One TMDB read per title per six hours per server; the detail pages and their metadata share it.
export const movie = (id: number) => cached("movie:"+id, () => movieDetails(tmdbToken(), id));
export const series = (id: number) => cached("tv:"+id, () => seriesDetails(tmdbToken(), id));
export const person = (id: number) => cached("person:"+id, () => personDetails(tmdbToken(), id));
