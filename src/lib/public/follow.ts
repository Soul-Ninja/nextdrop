import "server-only";
import { movieReleases, seriesReleases, watchOptions } from "../sources/catalog";
import { arrivalRelease } from "../sources/motn";
import { arrivals } from "./arrivals";
import { series } from "./catalog";
import { brief } from "./feeds";
import { splitReleases, type ReleaseInfo } from "./release";

// Fresh dates for watchlist titles. The list arrives from the visitor's browser and is not stored or logged.
export type FollowState = {type: "movie" | "tv"; id: number; cinema: ReleaseInfo | null; digital: ReleaseInfo | null;
  next: ReleaseInfo | null; arriving: ReleaseInfo | null; streaming: {name: string; logo: string | null}[];
  genres: string[]; rating: number | null; votes: number; year: string | null};

export async function followStates(region: string, items: {type: "movie" | "tv"; id: number}[], today: string) {
  const checkedAt = new Date().toISOString();
  const scheduled = await arrivals(region, today).catch(() => []);
  // The soonest named-platform arrival for a title, if Movie of the Night lists one.
  const arrivingFor = (type: "movie" | "tv", id: number) => {
    const hit = scheduled.find(item => item.type === type && item.id === id);
    return hit ? arrivalRelease(hit, region, checkedAt) : null;
  };
  const states = await Promise.all(items.map(async ({type, id}): Promise<FollowState | null> => {
    try {
      if (type === "movie") {
        const film = await brief(id);
        if (!film) return null;
        const arriving = arrivingFor(type, id);
        const dates = splitReleases([...movieReleases(film, checkedAt).filter(info => info.region === region), ...(arriving ? [arriving] : [])], today);
        return {type, id, ...dates, arriving, streaming: watchOptions(film["watch/providers"], region).stream.map(p => ({name: p.name, logo: p.logo})),
          genres: film.genres.map(g => g.name), rating: film.vote_count >= 20 ? film.vote_average : null, votes: film.vote_count,
          year: film.release_date?.slice(0, 4) || null};
      }
      const show = await series(id);
      if (!show) return null;
      const arriving = arrivingFor(type, id);
      return {type, id, ...splitReleases([...seriesReleases(show, checkedAt), ...(arriving ? [arriving] : [])], today), cinema: null, digital: null, arriving,
        streaming: watchOptions(show["watch/providers"], region).stream.map(p => ({name: p.name, logo: p.logo})),
        genres: show.genres.map(g => g.name), rating: show.vote_count >= 20 ? show.vote_average : null, votes: show.vote_count,
        year: show.first_air_date?.slice(0, 4) || null};
    } catch { return null; } // One failed title keeps its saved snapshot; the rest still refresh.
  }));
  return states.filter((state): state is FollowState => state !== null);
}
