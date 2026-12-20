import "server-only";
import { movieReleases, seriesReleases, watchOptions } from "../sources/catalog";
import { series } from "./catalog";
import { brief } from "./feeds";
import { splitReleases, type ReleaseInfo } from "./release";

// Fresh dates for watchlist titles. The list arrives from the visitor's browser and is not stored or logged.
export type FollowState = {type: "movie" | "tv"; id: number; cinema: ReleaseInfo | null; digital: ReleaseInfo | null;
  next: ReleaseInfo | null; streaming: {name: string; logo: string | null}[]};

export async function followStates(region: string, items: {type: "movie" | "tv"; id: number}[], today: string) {
  const checkedAt = new Date().toISOString();
  const states = await Promise.all(items.map(async ({type, id}): Promise<FollowState | null> => {
    try {
      if (type === "movie") {
        const film = await brief(id);
        if (!film) return null;
        const dates = splitReleases(movieReleases(film, checkedAt).filter(info => info.region === region), today);
        return {type, id, ...dates, streaming: watchOptions(film["watch/providers"], region).stream.map(p => ({name: p.name, logo: p.logo}))};
      }
      const show = await series(id);
      if (!show) return null;
      return {type, id, ...splitReleases(seriesReleases(show, checkedAt), today), cinema: null, digital: null,
        streaming: watchOptions(show["watch/providers"], region).stream.map(p => ({name: p.name, logo: p.logo}))};
    } catch { return null; } // One failed title keeps its saved snapshot; the rest still refresh.
  }));
  return states.filter((state): state is FollowState => state !== null);
}
