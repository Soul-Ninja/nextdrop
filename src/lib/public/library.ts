import type { ReleaseInfo } from "./release";

// A library entry: where it sits (plan, watching, watched) and whether it is a Top pick. Rows saved before
// collections existed have neither field and read as "plan", not a favourite.
export type Status = "plan" | "watching" | "watched";
export const STATUSES: Status[] = ["plan", "watching", "watched"];
export const statusLabel: Record<Status, string> = {plan: "Plan to watch", watching: "Watching", watched: "Watched"};
export type Followed = {
  type: "movie" | "tv"; id: number; title: string; poster: string | null; region: string;
  release: ReleaseInfo | null; savedAt: string; status: Status; fav: boolean; movedAt?: string;
};

// The same movie or series, whatever country it was saved for.
export const sameTitle = (a: {type: string; id: number}, b: {type: string; id: number}) => a.type === b.type && a.id === b.id;

// Change where a title sits. A Top pick is something you have seen, so marking one also files it under Watched;
// moving it back to plan or watching keeps the heart only if you set it again.
export function placeTitle(rows: Followed[], item: Omit<Followed, "savedAt" | "status" | "fav" | "movedAt">,
  change: {status?: Status; fav?: boolean} | "remove", now = new Date().toISOString()): Followed[] {
  const current = rows.find(row => sameTitle(row, item) && row.region === item.region);
  const rest = rows.filter(row => !(sameTitle(row, item) && row.region === item.region));
  if (change === "remove") return rest;
  const fav = change.fav ?? (change.status && change.status !== "watched" ? false : current?.fav ?? false);
  const status: Status = fav ? "watched" : change.status ?? current?.status ?? "plan";
  return [...rest, {...current, ...item, savedAt: current?.savedAt ?? now, status, fav, movedAt: now}];
}


// Numbered pages, five at a time around the current one; the window moves on as the collection grows.
export function pageWindow(page: number, pages: number, span = 5) {
  const start = Math.max(1, Math.min(page - Math.floor(span / 2), pages - span + 1));
  return Array.from({length: Math.min(span, pages)}, (_, i) => start + i);
}
