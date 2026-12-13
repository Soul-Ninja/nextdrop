import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import postgres from "postgres";
import { ingest } from "../src/lib/ingestion/runner";
import { stage } from "../src/lib/verification/extract";
import cohort from "../tests/fixtures/pilot/cohort.json";
import primary from "../tests/fixtures/pilot/primary.json";
import dates from "../tests/fixtures/synthetic/tmdb-release-dates.json";
import offers from "../tests/fixtures/synthetic/tmdb-watch-providers.json";

async function pilot(db: postgres.Sql) {
  const [target] = await db`select current_database() as name,
    exists(select from nextdrop.sources) or exists(select from nextdrop.titles) as populated`;
  assert.match(target.name,/^fixture_pilot_[a-z0-9_]+$/);
  assert.equal(target.populated,false);
  assert.equal(new Set(cohort.map(row => row.title)).size,100);
  process.env.TMDB_READ_ACCESS_TOKEN = "offline";
  // Synthetic IDs are local slot numbers. Never send them to a provider.
  const titles = cohort.map(({title,year},index) => ({
    media_type: "movie", title, release_year: year, tmdb_id: dates.id + index,
  }));
  await db`insert into nextdrop.titles ${db(titles)}`;
  for (const [name,fixture] of Object.entries({
    tmdb_release_dates: dates, tmdb_watch_providers: offers,
  })) {
    const [source] = await db`insert into nextdrop.sources
      (name,origin,adapter,regions,enabled,permission_status,retention_policy)
      values (${name},'fixture.invalid','api','{IN}',true,'approved','fixture only') returning id`;
    try {
      for (let i = 0; i < titles.length + 1; i++) {
        const result = await ingest(db,source.id,async url => {
          const id = Number(url.pathname.split("/")[3]);
          assert.equal(id,titles[i % titles.length].tmdb_id);
          const empty = name === "tmdb_watch_providers" && i % 10 === 9;
          return { status: 200, body: JSON.stringify({ id, results: empty ? {} : fixture.results }) };
        });
        assert.equal(result,"success");
      }
      assert.equal(await ingest(db,source.id,async () => ({status: 403,body: ""})),"failed");
    } finally {
      await db`update nextdrop.sources set enabled=false where id=${source.id}`;
    }
  }
  const [provider] = await db`insert into nextdrop.providers(name,slug)
    values ('JioHotstar','jiohotstar') returning id`;
  await db`insert into nextdrop.provider_regions(provider_id,region) values (${provider.id},'IN')`;
  const [fixtureProvider] = await db`insert into nextdrop.providers(name,slug)
    values ('Fixture Cinema','fixture-cinema') returning id`;
  await db`insert into nextdrop.provider_regions(provider_id,region,external_provider_id)
    values (${fixtureProvider.id},'IN','900001')`;
  const [press] = await db`insert into nextdrop.sources(name,origin,adapter,regions,permission_status)
    values ('manual_sample','jiostar.com','fixture','{IN}','approved') returning id`;
  for (const sample of primary) {
    const {url,date,...fields} = sample;
    const excerpt = JSON.stringify({ ...fields,
      assertion_kind: "announcement", timing: {precision:"day",date_start:date} });
    const hash = createHash("sha256").update(excerpt).digest("hex");
    await db`insert into nextdrop.evidence(source_id,external_id,canonical_url,origin_key,
      content_hash,fetched_at,permitted_excerpt)
      values (${press.id},${url},${url},${url},${hash},clock_timestamp(),${excerpt})`;
  }
  for (const row of await db`select id from nextdrop.evidence`) await stage(db,row.id);
  const [gate] = await db`select (select count(*)::int from nextdrop.claims) as claims,
    (select count(*)::int from nextdrop.review_queue where state='pending') as pending,
    (select count(*)::int from nextdrop.release_events where published) as published`;
  assert.equal(gate.claims,292);
  assert.equal(gate.pending,gate.claims);
  assert.equal(gate.published,0);
  const [review] = await db`select count(*)::int as matched from nextdrop.claims c
    join nextdrop.titles t on c.title_id=t.id join nextdrop.providers p on c.provider_id=p.id
    join nextdrop.evidence e on e.id=c.evidence_id
    where e.source_id=${press.id} and c.region='IN' and c.exact_at is null
      and c.review_state='pending' and p.name='JioHotstar' and c.precision='day'`;
  assert.equal(review.matched,primary.length);
  console.log(gate);
  console.table(await db`select t.title,c.edition_key,c.region,p.name,c.release_type,
      c.date_start::text,c.exact_at,c.review_state from nextdrop.claims c
      join nextdrop.titles t on t.id=c.title_id join nextdrop.providers p on p.id=c.provider_id
      join nextdrop.evidence e on e.id=c.evidence_id where e.source_id=${press.id}`);
}

const url = process.env.PILOT_DATABASE_URL;
if (!url) throw new Error("Set PILOT_DATABASE_URL for a fresh disposable pilot database");
const db = postgres(url,{max:1});
pilot(db).finally(() => db.end());
