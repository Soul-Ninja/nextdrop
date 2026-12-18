import { calendarZone } from "./calendar";
import { countdownTarget, type Release } from "./domain";

// Editorial presentation only: artwork and video for titles worth featuring, in editorial order.
// No date, region availability or release claim lives here. A pick appears only when the
// published projection holds a confirmed, verified and evidenced theatrical date for it.
const presentation = [
  {region:"IN", title:"Avengers: Doomsday", series:"Avengers", name:"Doomsday",
    image:"incursion", studio:"IndiaMarvel", video:"YNtg5ZWXts0"},
  {region:"IN", title:"Dune: Part Three", series:"Dune", name:"Part Three",
    image:"desert", studio:"Warner Bros. India", video:"bqeCyGTVJkM"},
  {region:"IN", title:"Godzilla x Kong: Supernova", series:"Godzilla x Kong", name:"Supernova",
    image:"nova", studio:"Warner Bros. India", video:"Dnlp5dXDzF8"},
];

export function calendarDays(day:string, today:string) {
  // Comparing ISO calendar labels avoids assuming any premiere time.
  return (Date.parse(day) - Date.parse(today)) / 86400000;
}

// The single regional calendar date a confirmed theatrical record supports, or null.
function evidencedDate(row:Release, zone:string) {
  if (row.status!=="confirmed" || !row.last_verified_at || !row.release_year ||
      !row.evidence_links.length) return null;
  if (row.precision==="day" && row.date_start && !row.date_end && !row.exact_at) return {date:row.date_start,target:null};
  const target = countdownTarget(row);
  if (!target) return null;
  return {date:new Intl.DateTimeFormat("sv-SE",{timeZone:zone}).format(new Date(target)),target};
}

export function spotlights(region:string,today:string,records:Release[]) {
  const zone = calendarZone(region);
  return presentation.flatMap(movie=>{
    if (region !== movie.region) return [];
    const rows = records.filter(row=>row.region===region && row.release_type==="theatrical" &&
      row.title.toLowerCase()===movie.title.toLowerCase());
    // Ambiguous identity (remakes, duplicates) or no published record: do not feature.
    if (!rows.length || new Set(rows.map(row=>row.title_id)).size>1) return [];
    const dates = rows.map(row=>evidencedDate(row,zone));
    // Every theatrical record must agree; any unconfirmed, unevidenced or differing record suppresses the pick.
    if (dates.some(value=>!value)) return [];
    const date = dates[0]!.date;
    if (dates.some(value=>value!.date!==date) || date < today) return [];
    const targets = new Set(dates.map(value=>value!.target).filter(Boolean));
    if (targets.size>1) return [];
    const row = rows[0];
    return [{...movie,title:row.title,date,target:[...targets][0] ?? null,titleId:row.title_id}];
  });
}
export type Spotlight = ReturnType<typeof spotlights>[number];
export const spotlightTitles = presentation.map(item=>item.title.toLowerCase());
