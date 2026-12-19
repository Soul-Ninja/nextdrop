// Whole calendar days between two ISO dates: TMDB lists a date, never a time, so no clock is shown.
export function daysUntil(date:string, today:string) {
  return Math.round((Date.parse(date)-Date.parse(today))/86400000);
}
