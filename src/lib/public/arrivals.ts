import "server-only";
import { unstable_cache } from "next/cache";
import { arrivalRelease, motnServiceIn, upcomingArrivals, type Arrival } from "../sources/motn";
import { cached } from "./cache";
import { calendarZone } from "./calendar";

// Named-platform arrivals from Movie of the Night. The free plan allows 1,000 requests a month, so the list
// is refreshed at most every 12 hours through Next's shared data cache (one result for every server
// instance), read in at most six pages, and skipped for ten minutes on this instance after a failure.
// shortcut: India only, with the services MOTN schedules there; add a country here once its quota cost is known.
const CATALOGS: Record<string, string[]> = {IN: ["netflix", "prime", "apple", "mubi"]};
// The Movie of the Night service behind a TMDB platform name, if this country's catalog list tracks it.
export const motnService = (region: string, providerName: string) => motnServiceIn(CATALOGS[region] ?? [], providerName);
const PAGES = 6;
let pausedUntil = 0;

const load = unstable_cache(async (region: string) =>
  upcomingArrivals(process.env.MOTN_API_KEY ?? "", region, calendarZone(region), CATALOGS[region], PAGES),
  ["motn-upcoming-v1"], {revalidate: 12 * 3600});

export async function arrivals(region: string, today: string): Promise<Arrival[]> {
  if (!CATALOGS[region] || !process.env.MOTN_API_KEY || Date.now() < pausedUntil) return [];
  const list = await cached("arrivals:" + region, () => load(region), 15 * 60 * 1000)
    .catch((error: Error) => {
      console.warn("Movie of the Night unavailable:", error.message);
      pausedUntil = Date.now() + 10 * 60 * 1000;
      return [] as Arrival[];
    });
  return list.filter(item => item.date >= today);
}

export const arrivalsFor = async (region: string, today: string, type: "movie" | "tv", id: number) =>
  (await arrivals(region, today)).filter(item => item.type === type && item.id === id)
    .map(item => arrivalRelease(item, region, new Date().toISOString()));
