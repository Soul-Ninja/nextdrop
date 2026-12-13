import { getCountry } from "countries-and-timezones";

export function calendarZone(region: string) {
  return getCountry(region)?.timezones[0] ?? "UTC";
}
export function week(region: string, now = new Date()) {
  const from = new Intl.DateTimeFormat("sv-SE",{timeZone:calendarZone(region),
    year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
  const end = new Date(from);
  end.setUTCDate(end.getUTCDate()+6);
  return {from,to:end.toISOString().slice(0,10)};
}
