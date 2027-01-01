import assert from "node:assert/strict";
import test from "node:test";
import { countdownTarget, movedOnTmdb, publicLink, querySchema, releaseDate, releaseFilters, stages, type Release } from "../src/lib/public/domain";
import { popularUpcoming, upcomingFilm, upcomingRelease } from "../src/lib/sources/upcoming";
import { regionCode } from "../src/lib/public/region";
import { week } from "../src/lib/public/calendar";
import { daysUntil } from "../src/lib/public/days";

test("calendar precision never fabricates a timestamp or guesses a date", () => {
  const base = {status:"confirmed",precision:"day",date_start:"2026-12-17",date_end:null,
    exact_at:null,last_verified_at:"2026-12-13T00:00:00Z"} as Release;
  assert.match(releaseDate(base),/17/);
  assert.equal(countdownTarget(base),null);
  assert.equal(releaseDate({...base,date_start:null}),"Date unknown");
  const timed = {...base,precision:"timestamp",date_start:null,exact_at:"2026-12-17T12:00:00Z"};
  assert.equal(countdownTarget(timed),timed.exact_at);
  assert.equal(countdownTarget({...timed,status:"reported"}),null);
  assert.equal(countdownTarget({...timed,last_verified_at:null}),null);
  assert.equal(countdownTarget({...timed,exact_at:"2026-12-17"}),null);
  assert.deepEqual(week("IN",new Date("2026-12-12T19:00:00Z")),{from:"2026-12-13",to:"2026-12-19"});
});

test("digital offers and subscription occupy distinct timeline stages", () => {
  assert.deepEqual(stages[1].types,["digital_rental","digital_purchase","digital_unspecified"]);
  assert.deepEqual(stages[2].types,["subscription"]);
});

test("regions, pagination and date ranges are validated", () => {
  assert.equal(querySchema.parse({region:"in"}).region,"IN");
  for (const params of [{region:"global"},{region:"ZZ"},{cursor:"-1"},{limit:"51"}]) {
    assert.equal(querySchema.safeParse(params).success,false);
  }
  assert.equal(releaseFilters.safeParse({from:"2026-12-14",to:"2026-12-13"}).success,false);
});

const host = process.env.NEXTDROP_TEST_PUBLIC_URL;
test("radar presents a single heading before labelled filters and weekly releases",{skip:!host},async () => {
  const response = await fetch(host+"/in");
  assert.equal(response.status,200);
  const html = await response.text();
  const heading = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1];
  assert.ok(heading);
  assert.equal(html.match(/<h1\b/g)?.length,1);
  assert.match(html,/href="\/in"[^>]*class="site-brand|class="site-brand[^"]*" href="\/in"/);
  const search = html.indexOf('id="q"');
  assert.ok(html.indexOf(heading) < search && search < html.indexOf('id="weekly"'));
  assert.match(html,/<label[^>]+for="q"/);
  assert.match(html,/<label[^>]+for="provider"/);
});

test("published API isolates region, hides drafts and paginates under reader role",{skip:!host},async () => {
  const id = "80300000-0000-4000-8000-000000000001";
  const draft = "80300000-0000-4000-8000-000000000002";
  const region = async (path:string) => {
    const response = await fetch(host+path);
    assert.equal(response.status,200);
    const body = await response.text();
    assert.doesNotMatch(body,/PRIVATE TEST EXCERPT|Unpublished Fixture/);
    return JSON.parse(body);
  };
  const india = await region("/api/titles/"+id+"?region=IN");
  assert.deepEqual(india.items.map((item:Release)=>item.release_type),["digital_rental","theatrical"]);
  assert.equal(india.items[0].exact_at,null);
  assert.deepEqual(india.items[0].evidence_links,["https://example.invalid/announcement"]);
  assert.deepEqual((await region("/api/releases?region=US")).items.map((item:Release)=>item.release_type),["subscription"]);
  assert.equal((await region("/api/titles?region=AU")).items.length,0);
  assert.equal((await region("/api/updates?region=IN")).items.length,2);
  const first = await region("/api/titles/"+id+"?region=IN&limit=1");
  const second = await region("/api/titles/"+id+"?region=IN&limit=1&cursor="+first.nextCursor);
  assert.notEqual(first.items[0].id,second.items[0].id);
  assert.equal(second.nextCursor,null);
  assert.equal((await fetch(host+"/api/titles/"+draft+"?region=IN")).status,404);
  assert.equal((await fetch(host+"/api/releases?region=ZZ")).status,400);
});

const film = (dates:Record<string,[number,string][]>, extra:Record<string,unknown> = {}) => ({
  id:42, title:"Synthetic Feature", overview:"Fixture overview.", poster_path:"/poster.jpg", backdrop_path:"/art.jpg",
  genres:[{name:"Action"},{name:"Adventure"}],
  release_dates:{results:Object.entries(dates).map(([iso_3166_1,list])=>({iso_3166_1,
    release_dates:list.map(([type,date])=>({type,release_date:date+"T00:00:00.000Z"}))}))},
  videos:{results:[
    {site:"YouTube",type:"Teaser",official:true,key:"aaaaaaaaaaa"},
    {site:"YouTube",type:"Trailer",official:false,key:"bbbbbbbbbbb"},
    {site:"YouTube",type:"Trailer",official:true,key:"ccccccccccc"}]},
  ...extra,
});

test("upcoming films use the visitor's cinema date, else a named country, never digital or past dates",()=>{
  const today = "2026-12-19";
  const local = upcomingRelease(film({US:[[3,"2027-03-01"]],IN:[[4,"2027-01-05"],[3,"2027-03-05"]]}),"IN",today);
  assert.deepEqual([local?.date,local?.country,local?.regional,local?.limited],["2027-03-05","IN",true,false]);
  assert.equal(local?.trailer,"ccccccccccc");
  assert.equal(local?.source,"https://www.themoviedb.org/movie/42/releases");
  const abroad = upcomingRelease(film({GB:[[3,"2027-03-02"]],US:[[2,"2027-02-01"],[3,"2027-03-01"]],IN:[[4,"2027-01-05"]]}),"IN",today);
  assert.deepEqual([abroad?.date,abroad?.country,abroad?.regional],["2027-03-01","US",false]);
  const limited = upcomingRelease(film({IN:[[2,"2027-02-01"]]}),"IN",today);
  assert.deepEqual([limited?.date,limited?.limited],["2027-02-01",true]);
  assert.equal(upcomingRelease(film({IN:[[3,"2026-12-18"]],US:[[4,"2027-01-01"]]}),"IN",today),null);
  assert.equal(upcomingRelease(film({IN:[[3,"2027-03-05"]]},{adult:true}),"IN",today),null);
  assert.equal(upcomingRelease(film({IN:[[3,"0000-01-01"]]}),"IN",today),null);
  assert.equal(upcomingRelease(film({IN:[[3,"2027-03-05"]]},{poster_path:"javascript:alert(1)"}),"IN",today),null);
  assert.equal(upcomingRelease(film({IN:[[3,"2027-03-05"]]},{videos:{results:[{site:"Vimeo",type:"Trailer",official:true,key:"ccccccccccc"}]}}),"IN",today)?.trailer,null);
  assert.equal(daysUntil("2027-03-05",today),76);
  assert.equal(daysUntil(today,today),0);
});

test("popular upcoming reads TMDB once per film, keeps order and drops failures and art-less listings",async ()=>{
  const seen:string[] = [];
  const read = async (url:URL)=>{
    seen.push(url.pathname+url.search);
    if (url.pathname==="/3/discover/movie") return {status:200,body:JSON.stringify({page:1,results:[{id:1},{id:2},{id:3},{id:4,adult:true}]})};
    const id = Number(url.pathname.split("/").pop());
    if (id===2) return {status:404,body:""};
    return {status:200,body:JSON.stringify(film({US:[[3,"2027-05-0"+id]]},{id,title:"Film "+id,poster_path:id===3 ? null : "/p.jpg"}))};
  };
  const films = await popularUpcoming("token","IN","2026-12-19",read);
  assert.deepEqual(films.map(item=>item.title),["Film 1"]);
  assert.match(seen[0],/primary_release_date\.gte=2026-12-20&primary_release_date\.lte=2028-01-23/);
  assert.equal(seen.filter(path=>path.startsWith("/3/movie/")).length,3);
  await assert.rejects(popularUpcoming("","IN","2026-12-19",read));
});

test("a single film page reads one TMDB detail and keeps listings without a future cinema date off the radar",async ()=>{
  const seen:string[] = [];
  const read = async (url:URL)=>{
    seen.push(url.pathname+url.search);
    const id = Number(url.pathname.split("/").pop());
    if (id===9) return {status:404,body:""};
    if (id===10) return {status:401,body:""};
    return {status:200,body:JSON.stringify(film(id===7 ? {IN:[[3,"2027-04-02"]]} : {IN:[[4,"2027-04-02"]]},{id}))};
  };
  const listed = await upcomingFilm("token",7,"IN","2026-12-19",read);
  assert.deepEqual([listed?.id,listed?.date,listed?.regional],[7,"2027-04-02",true]);
  assert.equal(seen[0],"/3/movie/7?language=en-US&append_to_response=release_dates%2Cvideos");
  assert.equal(await upcomingFilm("token",8,"IN","2026-12-19",read),null);
  assert.equal(await upcomingFilm("token",9,"IN","2026-12-19",read),null);
  await assert.rejects(upcomingFilm("token",10,"IN","2026-12-19",read));
  await assert.rejects(upcomingFilm("",7,"IN","2026-12-19",read));
});

test("route segments that are not country codes become 404s instead of crashing",()=>{
  assert.equal(regionCode("in"),"IN");
  assert.equal(regionCode("US"),"US");
  for (const segment of ["apple-touch-icon.png","zz","icon","x",""])
    assert.throws(()=>regionCode(segment),(error:{digest?:string})=>String(error.digest).includes("404"),segment);
});

test("a TMDB-only reviewed day is hidden once TMDB moves it, and only then", () => {
  const row = {region: "IN", release_type: "theatrical", precision: "day", date_start: "2027-01-01",
    evidence_links: ["https://www.themoviedb.org/movie/1300926/releases"]} as Release;
  const moved = [{kind: "theatrical", region: "IN", date: "2027-01-08"}, {kind: "theatrical", region: "US", date: "2027-01-01"}];
  assert.equal(movedOnTmdb(row, moved), true);
  assert.equal(movedOnTmdb(row, [{kind: "limited", region: "IN", date: "2027-01-01"}]), false);
  assert.equal(movedOnTmdb(row, undefined), false, "no fresh read keeps the last reviewed state");
  assert.equal(movedOnTmdb({...row, evidence_links: [...row.evidence_links, "https://example.com/press"]}, moved), false, "other evidence keeps it");
  assert.equal(movedOnTmdb({...row, release_type: "subscription"}, moved), false);
  assert.equal(movedOnTmdb({...row, evidence_links: ["https://api.themoviedb.org/3/movie/1300926/release_dates"]}, moved), true);
  assert.equal(releaseDate({...row, status: "reported", date_end: null, exact_at: null} as Release), "1 Jan 2027");
});

test("TMDB API evidence addresses are shown as the public TMDB page", () => {
  assert.equal(publicLink("https://api.themoviedb.org/3/movie/1300926/release_dates"), "https://www.themoviedb.org/movie/1300926/releases");
  assert.equal(publicLink("https://api.themoviedb.org/3/movie/7/watch/providers"), "https://www.themoviedb.org/movie/7/watch");
  assert.equal(publicLink("https://www.themoviedb.org/movie/7/releases"), "https://www.themoviedb.org/movie/7/releases");
  assert.equal(publicLink("https://api.themoviedb.org/3/movie/7/release_dates?x=1"), "https://api.themoviedb.org/3/movie/7/release_dates?x=1");
});
