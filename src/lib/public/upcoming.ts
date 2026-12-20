import "server-only";
import { popularUpcoming, upcomingFilm, type Upcoming } from "../sources/upcoming";
import { cached, tmdbToken } from "./cache";

export const LISTINGS = 18;

export function upcoming(region:string, today:string) {
  return cached<Upcoming[]>("list:"+region+":"+today,()=>popularUpcoming(tmdbToken(),region,today,undefined,LISTINGS));
}

export function film(region:string, today:string, id:number) {
  return cached<Upcoming|null>("film:"+id+":"+region+":"+today,()=>upcomingFilm(tmdbToken(),id,region,today));
}
