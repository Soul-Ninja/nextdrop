import { z } from "zod";
import { region, timing } from "../domain/release";

export const querySchema = z.strictObject({
  region: z.string().transform(s => s.toUpperCase()).pipe(region).default("IN"),
  limit: z.string().regex(/^\d{1,2}$/).transform(Number).pipe(z.int().min(1).max(50)).default(20),
  cursor: z.string().regex(/^\d{1,7}$/).transform(Number).default(0),
});
export const date = z.iso.date().refine(value => !value.startsWith("0000"));
export const releaseFilters = z.strictObject({
  from: date.optional(), to: date.optional(), provider: z.uuid().optional(),
}).refine(value => !value.from || !value.to || value.from <= value.to);

export type Release = {
  id: string; title_id: string; title: string; release_year: number | null; region: string;
  provider_id: string | null; provider: string | null; release_type: string; edition_key: string | null;
  status: string; precision: string; date_start: string | null; date_end: string | null;
  exact_at: string | null; last_verified_at: string | null; version: number; evidence_links: string[];
  tmdb_id?: string | number | null; // present once migration 006 is applied
};
export type Title = { id: string; title: string; release_year: number | null };
export type Update = Release & { updated_at: string; update_id: string; update_version: number; update_status: string };
export const stages = [
  { label: "Theatrical", types: ["theatrical"] },
  { label: "Digital / VOD", types: ["digital_rental","digital_purchase","digital_unspecified"] },
  { label: "Subscription OTT", types: ["subscription"] },
  { label: "Physical", types: ["physical"] },
];
export const typeLabel: Record<string,string> = {
  theatrical:"Theatrical", digital_rental:"Rental", digital_purchase:"Purchase",
  digital_unspecified:"Digital", subscription:"Subscription", physical:"Physical",
};
export const statusLabel: Record<string,string> = {
  confirmed:"Confirmed", reported:"Reported", conflicting:"Conflicting", estimated:"Estimated",
  unknown:"Unknown", streaming_now:"Streaming now",
};

export function releaseDate(row: Release) {
  const result = timing.safeParse({
    precision: row.precision,
    ...(row.date_start ? {date_start: row.date_start} : {}),
    ...(row.date_end ? {date_end: row.date_end} : {}),
    ...(row.exact_at ? {exact_at: row.exact_at} : {}),
  });
  if (!result.success) return "Date unknown";
  const value = result.data;
  const format = (day: string, month = false) => new Intl.DateTimeFormat("en-GB", {
    timeZone:"UTC", year:"numeric", month:"short", ...(month ? {} : {day:"numeric"}),
  }).format(new Date(day));
  switch (value.precision) {
    case "timestamp": return new Date(value.exact_at).toISOString().replace("T"," ").slice(0,16) + " UTC";
    case "range": return format(value.date_start) + " – " + format(value.date_end);
    case "month": return format(value.date_start,true);
    case "day": return format(value.date_start);
    default: return "Date unknown";
  }
}

// A reviewed day that rests only on TMDB is out of date once TMDB's current list for that film, country and
// release type no longer has it (TMDB moved the date after the last ingest). Other evidence, or no fresh read, keeps it.
const tmdbKinds: Record<string, string[]> = {theatrical: ["theatrical", "limited"], digital_unspecified: ["digital"], physical: ["physical"]};
export function movedOnTmdb(row: Release, current: {kind: string; region: string | null; date: string | null}[] | undefined) {
  const kinds = tmdbKinds[row.release_type];
  if (!current || !kinds || row.precision !== "day" || !row.date_start || !row.evidence_links.length
    || !row.evidence_links.every(link => /^https:\/\/(www|api)\.themoviedb\.org\//.test(link))) return false;
  return !current.some(info => info.region === row.region && kinds.includes(info.kind) && info.date === row.date_start);
}

export function countdownTarget(row: Release) {
  if (row.status !== "confirmed" || !row.last_verified_at || row.precision !== "timestamp" ||
      row.date_start || row.date_end) return null;
  const parsed = timing.safeParse({precision: row.precision, exact_at: row.exact_at});
  return parsed.success ? row.exact_at : null;
}
export const countryNames = new Intl.DisplayNames(["en"], {type:"region"});

export function usableLink(value: string) {
  try {
    const url = new URL(value);
    return ["http:","https:"].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}

// Evidence read through TMDB's API (token-only address) is shown as the public TMDB page for the same film.
// Stored evidence is append-only, so the address is mapped for display rather than rewritten.
export const publicLink = (value: string) =>
  value.replace(/^https:\/\/api\.themoviedb\.org\/3\/movie\/(\d+)\/release_dates$/, "https://www.themoviedb.org/movie/$1/releases")
    .replace(/^https:\/\/api\.themoviedb\.org\/3\/movie\/(\d+)\/watch\/providers$/, "https://www.themoviedb.org/movie/$1/watch");
