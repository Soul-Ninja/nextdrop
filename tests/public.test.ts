import assert from "node:assert/strict";
import test from "node:test";
import { countdownTarget, querySchema, releaseDate, releaseFilters, stages, type Release } from "../src/lib/public/domain";
import { calendarDays, spotlights } from "../src/lib/public/spotlight";
import { week } from "../src/lib/public/calendar";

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

const dated = {id:"a",title:"Godzilla x Kong: Supernova",region:"IN",release_year:2027,title_id:"one",
  provider_id:null,provider:null,edition_key:null,version:1,release_type:"theatrical",precision:"day",
  status:"confirmed",date_start:"2027-03-26",date_end:null,exact_at:null,
  last_verified_at:"2026-12-12T10:00:00Z",evidence_links:["https://example.invalid/fixture"]} as Release;
const featured = (today:string,...records:Release[])=>spotlights("IN",today,records).find(item=>item.title===dated.title);

test("spotlight shows only dates held by confirmed, evidenced records",()=>{
  const now = "2026-12-19";
  // Editorial artwork alone never produces a feature or a date.
  assert.deepEqual(spotlights("IN",now,[]),[]);
  const pick = featured(now,dated);
  assert.equal(pick?.date,"2027-03-26");
  assert.equal(pick?.titleId,"one");
  assert.equal(pick?.target,null);
  assert.equal(calendarDays(pick!.date,now),97);
  assert.equal(featured("2027-03-26",dated)?.date,"2027-03-26");
  assert.equal(featured("2027-03-27",dated),undefined);
  assert.deepEqual(spotlights("US",now,[{...dated,region:"US"}]),[]);
  for (const change of [{status:"reported"},{status:"conflicting"},{evidence_links:[]},{last_verified_at:null},
    {release_year:null},{release_type:"digital_rental"},{precision:"month",date_start:"2027-03-01"},
    {precision:"range",date_end:"2027-03-31"},{precision:"unknown",date_start:null}] as Partial<Release>[])
    assert.equal(featured(now,{...dated,...change}),undefined,JSON.stringify(change));
});

test("spotlight suppresses ambiguous or disagreeing records and ticks only for evidenced times",()=>{
  const now = "2026-12-19";
  const timed = {...dated,id:"b",precision:"timestamp",date_start:null,exact_at:"2027-03-25T20:30:00Z"} as Release;
  const pick = featured(now,timed);
  assert.equal(pick?.target,timed.exact_at);
  assert.equal(pick?.date,"2027-03-26"); // 02:00 on 26 March in India
  assert.equal(featured(now,dated,timed)?.target,timed.exact_at);
  assert.equal(featured(now,dated,{...dated,title_id:"two"}),undefined);
  assert.equal(featured(now,dated,{...dated,id:"c",date_start:"2027-04-02"}),undefined);
  assert.equal(featured(now,dated,{...dated,id:"c",status:"conflicting"}),undefined);
  assert.equal(featured(now,timed,{...timed,id:"c",exact_at:"2027-03-26T05:30:00Z"}),undefined);
});
