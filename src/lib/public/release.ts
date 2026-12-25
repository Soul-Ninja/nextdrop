// One release model for every surface: hero, cards, detail pages and the watchlist.
// Pure and dependency-free so server pages and client countdowns compute the same thing.

export type Precision = "time" | "day" | "month" | "year" | "unknown";
export type ReleaseKind = "theatrical" | "limited" | "premiere" | "digital" | "physical" | "tv" | "air" | "streaming";
// confirmed: a reviewed official announcement. listed: a source listing such as TMDB (not verified).
// estimated: only a month or year is known; the countdown runs to the start of that window.
export type Confidence = "confirmed" | "listed" | "estimated";

export type ReleaseInfo = {
  kind: ReleaseKind;
  region: string | null;      // ISO country the date applies to; null for worldwide/series air dates
  date: string | null;        // yyyy-mm-dd: the day, or the first day of a month/year window
  at: string | null;          // ISO instant, only when an official time exists
  precision: Precision;
  confidence: Confidence;
  provider: string | null;    // streaming platform when the source names one
  label: string | null;       // e.g. "S2 E1"
  source: {name: string; url: string};
  checkedAt: string;          // when NextDrop last read the source (ISO)
};

export type Countdown =
  | {mode: "clock"; target: number}
  | {mode: "days"; days: number; estimated: boolean}
  | {mode: "today"}
  | {mode: "window"}          // inside an announced month/year with no exact date yet
  | {mode: "released"};

const DAY = 86_400_000;
const valid = (value: string | null): value is string => !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !value.startsWith("0000");

// Calendar date in a time zone, e.g. Asia/Kolkata for Indian visitors.
export function todayIn(zone: string, now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit"}).format(now);
}

export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY);
}

function windowEnd(info: ReleaseInfo) {
  const [y, m] = info.date!.split("-").map(Number);
  return info.precision === "year" ? `${y}-12-31`
    : new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

// The countdown a release supports. Never more precise than its source: a clock only for an official time,
// whole days for a date, a labelled estimate to the window start for a month or year, nothing for unknown.
export function countdown(info: ReleaseInfo, today: string, now = Date.now()): Countdown | null {
  if (info.precision === "time") {
    const target = info.at ? Date.parse(info.at) : NaN;
    if (!Number.isFinite(target)) return null;
    return target > now ? {mode: "clock", target} : {mode: "released"};
  }
  if (info.precision === "unknown" || !valid(info.date)) return null;
  const days = daysBetween(today, info.date);
  if (info.precision === "day") return days > 0 ? {mode: "days", days, estimated: false} : days === 0 ? {mode: "today"} : {mode: "released"};
  if (days > 0) return {mode: "days", days, estimated: true};
  return today <= windowEnd(info) ? {mode: "window"} : null; // a passed window without news is stale, not "released"
}

export function released(info: ReleaseInfo, today: string) {
  const state = countdown(info, today);
  return state?.mode === "released" || state?.mode === "today";
}

const MONTH = new Intl.DateTimeFormat("en-GB", {timeZone: "UTC", month: "long", year: "numeric"});
const LONG = new Intl.DateTimeFormat("en-GB", {timeZone: "UTC", weekday: "short", day: "numeric", month: "long", year: "numeric"});
const SHORT = new Intl.DateTimeFormat("en-GB", {timeZone: "UTC", day: "numeric", month: "short", year: "numeric"});

export function formatRelease(info: ReleaseInfo, style: "long" | "short" = "long", zone = "Asia/Kolkata") {
  if (info.precision === "time" && info.at) return new Intl.DateTimeFormat("en-GB", {timeZone: zone, dateStyle: "medium", timeStyle: "short"}).format(new Date(info.at));
  if (!valid(info.date) || info.precision === "unknown") return "Date to be announced";
  if (info.precision === "year") return info.date.slice(0, 4);
  if (info.precision === "month") return MONTH.format(new Date(info.date));
  return (style === "long" ? LONG : SHORT).format(new Date(info.date));
}

export const formatDay = (date: string | null | undefined, style: "long" | "short" = "short") =>
  valid(date ?? null) ? (style === "long" ? LONG : SHORT).format(new Date(date!)) : null;

export const kindLabel: Record<ReleaseKind, string> = {
  theatrical: "In cinemas", limited: "Limited cinema release", premiere: "Premiere", digital: "Digital release",
  physical: "Physical release", tv: "TV premiere", air: "Next episode", streaming: "Streaming",
};

export function confidenceLabel(info: ReleaseInfo) {
  if (info.confidence === "confirmed") return "Confirmed";
  if (info.confidence === "estimated") return info.precision === "year" ? "Estimated · year announced" : "Estimated · month announced";
  return "Listed · not verified"; // sources are credited in the footer
}

// Prefer the soonest upcoming release; otherwise the most recent past one.
export function primary(list: ReleaseInfo[], today: string) {
  const dated = list.filter(info => valid(info.date) || info.at);
  const key = (info: ReleaseInfo) => info.at?.slice(0, 10) ?? info.date!;
  const upcoming = dated.filter(info => key(info) >= today).sort((a, b) => key(a).localeCompare(key(b)));
  if (upcoming.length) return upcoming[0];
  return dated.sort((a, b) => key(b).localeCompare(key(a)))[0] ?? null;
}

// A followed title's dates in one country, kept apart by release type: cinemas, digital (paid or not yet
// named) and the next dated event of any kind. Series have no cinema or digital split.
export function splitReleases(list: ReleaseInfo[], today: string) {
  const of = (kinds: ReleaseKind[]) => primary(list.filter(info => kinds.includes(info.kind)), today);
  const cinema = of(["theatrical", "limited"]), digital = of(["digital"]);
  return {cinema, digital, next: primary([cinema, digital, of(["tv", "air", "streaming", "premiere"])].filter(Boolean) as ReleaseInfo[], today)};
}

// The instant a calendar day begins in a time zone (e.g. 00:00 IST), for counting down to a release day
// whose show time is not announced. Two passes settle the zone offset across a DST change.
export function dayStart(date: string, zone: string) {
  const [y, m, d] = date.split("-").map(Number);
  const offset = (at: number) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", {timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit",
      day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit"}).formatToParts(new Date(at)).map(x => [x.type, x.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - at;
  };
  const guess = Date.UTC(y, m - 1, d);
  const first = guess - offset(guess);
  return guess - offset(first);
}

export const zoneName = (zone: string) =>
  new Intl.DateTimeFormat("en-IN", {timeZone: zone, timeZoneName: "short"}).formatToParts(new Date()).find(p => p.type === "timeZoneName")?.value ?? zone;

// Which heading a release sits under on a date-grouped list. Never finer than its source: a month or year
// window groups under that month or year, an unknown date under "Date not announced".
const MONTH_NAME = new Intl.DateTimeFormat("en-GB", {timeZone: "UTC", month: "long"});
export function dateGroup(info: Pick<ReleaseInfo, "date" | "precision">, today: string) {
  if (info.precision === "unknown" || !valid(info.date)) return "Date not announced";
  if (info.precision === "year") return info.date.slice(0, 4);
  if (info.precision === "month") return MONTH.format(new Date(info.date));
  const days = daysBetween(today, info.date);
  if (days <= 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days < 7) return "Next 7 days";
  if (info.date.slice(0, 7) === today.slice(0, 7)) return "Later in " + MONTH_NAME.format(new Date(info.date));
  return MONTH.format(new Date(info.date));
}
