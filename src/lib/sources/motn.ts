import { z } from "zod";
import { request, type Reply } from "./http";
import { todayIn, type ReleaseInfo } from "../public/release";

// Movie of the Night Streaming Availability API (v4): titles scheduled to join a streaming catalogue.
// Responses are untrusted: validated here, malformed changes dropped. Free plan: 1,000 requests a month,
// so callers cache the result and read a bounded number of pages.
const BASE = "https://api.movieofthenight.com/v4";
export const MOTN_SOURCE = "Movie of the Night";
export const MOTN_ABOUT = "https://www.movieofthenight.com/about/api";
// MOTN lists upcoming additions only for these services; other catalogues always return nothing.
export const UPCOMING_SERVICES = ["netflix", "prime", "apple", "disney", "hbo", "mubi"];

const NETWORK = ["ECONNRESET", "ETIMEDOUT", "EAI_AGAIN", "ECONNREFUSED", "ABORT_ERR"];
const service = z.object({id: z.string().regex(/^[a-z0-9]{1,40}$/), name: z.string().trim().min(1).max(80)});
const change = z.object({
  changeType: z.literal("upcoming"), itemType: z.literal("show"), showId: z.string().max(40),
  showType: z.enum(["movie", "series"]), service, streamingOptionType: z.enum(["subscription", "free", "rent", "buy", "addon"]),
  addon: z.object({name: z.string().trim().max(80)}).nullish(),
  timestamp: z.int().positive().nullish(), link: z.string().url().max(500).nullish(),
});
const show = z.object({tmdbId: z.string().regex(/^(movie|tv)\/\d{1,9}$/).optional(), title: z.string().trim().min(1).max(300)});
const page = z.object({changes: z.array(z.unknown()).max(100), shows: z.record(z.string(), z.unknown()), hasMore: z.boolean(),
  nextCursor: z.string().max(100).nullish()});

export type Arrival = {type: "movie" | "tv"; id: number; title: string; service: string; serviceName: string;
  option: "subscription" | "free" | "rent" | "buy" | "addon"; date: string; link: string | null};

// Upcoming dated additions to the given catalogues in one country, within the API's 31-day window.
// Changes without an exact date are not requested: a platform with no date is not shown as a schedule.
// Timestamps carry a time of day (a catalogue's drop time), so the date is read in the country's own calendar.
// It is not an official release time, so no clock is shown.
export async function upcomingArrivals(key: string, country: string, zone: string, catalogs: string[], maxPages: number,
  read: (url: URL, headers: Record<string, string>) => Promise<Reply> = request) {
  if (!key) throw new Error("MOTN key missing");
  const out = new Map<string, Arrival>();
  let cursor: string | null | undefined;
  for (let i = 0; i < maxPages; i++) {
    const url = new URL(BASE + "/changes");
    url.search = new URLSearchParams({country: country.toLowerCase(), change_type: "upcoming", item_type: "show",
      catalogs: catalogs.join(","), order_direction: "asc", ...(cursor ? {cursor} : {})}).toString();
    // A dropped connection is retried twice; an HTTP refusal (quota, auth) never is, so it cannot spend more requests.
    let reply: Reply | undefined;
    for (let attempt = 0; !reply; attempt++) {
      try { reply = await read(url, {"X-API-Key": key}); }
      catch (error) { if (attempt >= 2 || !NETWORK.includes((error as NodeJS.ErrnoException).code ?? "")) throw error; }
    }
    if (reply.status !== 200) throw new Error("MOTN HTTP " + reply.status);
    const parsed = page.safeParse(JSON.parse(reply.body));
    if (!parsed.success) throw new Error("MOTN payload invalid");
    for (const raw of parsed.data.changes) {
      const c = change.safeParse(raw);
      if (!c.success || !c.data.timestamp) continue;
      const s = show.safeParse(parsed.data.shows[c.data.showId]);
      if (!s.success || !s.data.tmdbId) continue;
      const [kind, num] = s.data.tmdbId.split("/");
      const arrival: Arrival = {type: kind === "tv" ? "tv" : "movie", id: Number(num), title: s.data.title,
        service: c.data.service.id, serviceName: c.data.addon?.name ? `${c.data.addon.name} on ${c.data.service.name}` : c.data.service.name,
        option: c.data.streamingOptionType, date: todayIn(zone, new Date(c.data.timestamp * 1000)),
        link: c.data.link?.startsWith("https://") ? c.data.link : null};
      const key = `${arrival.type}:${arrival.id}:${arrival.service}`;
      const prior = out.get(key);
      if (!prior || arrival.date < prior.date) out.set(key, arrival);
    }
    cursor = parsed.data.nextCursor;
    if (!parsed.data.hasMore || !cursor) break;
  }
  return [...out.values()].sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}

const optionLabel = {subscription: "With subscription", free: "Free", rent: "To rent", buy: "To buy", addon: "With an add-on"};

// An arrival as a release in the shared model: a listed date, named platform, MOTN as the source.
export function arrivalRelease(a: Arrival, region: string, checkedAt: string): ReleaseInfo {
  return {kind: "streaming", region, date: a.date, at: null, precision: "day", confidence: "listed", provider: a.serviceName,
    label: optionLabel[a.option], source: {name: MOTN_SOURCE, url: a.link ?? MOTN_ABOUT}, checkedAt};
}

// TMDB and Movie of the Night name the same service differently ("Amazon Prime Video" / "Prime Video"); compare a
// plain key without case, spaces, "Amazon" or an ads tier, and match only services in the given catalog list.
const MOTN_BY_KEY: Record<string, string> = {netflix: "netflix", primevideo: "prime", appletv: "apple", appletvplus: "apple", mubi: "mubi"};
export const serviceKey = (name: string) => name.toLowerCase().replace(/amazon|with ads/g, "").replace(/[^a-z0-9]/g, "");
export function motnServiceIn(catalogs: string[], providerName: string) {
  const id = MOTN_BY_KEY[serviceKey(providerName)];
  return id && catalogs.includes(id) ? id : null;
}
