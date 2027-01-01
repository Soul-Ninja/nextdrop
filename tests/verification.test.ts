import test from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { extract, stage } from "../src/lib/verification/extract";
import { approve, resolve } from "../src/lib/verification/publish";
import dates from "./fixtures/synthetic/tmdb-release-dates.json";
import offers from "./fixtures/synthetic/tmdb-watch-providers.json";
import cases from "./fixtures/synthetic/claim-cases.json";

const [missing, invalid, conflict, correction,, stale] = cases.cases.map(c => c.input);
const fact = {
  title: "Paper Lantern", year: 2099, language: "en", provider: "Fixture Stream",
  region: "IN", assertion_kind: "announcement", release_type: "subscription",
  timing: { precision: "day", date_start: conflict.claims![0].dateStart },
};

test("TMDB dates and paid offers stay separate from subscription", () => {
  const claims = extract("tmdb_release_dates",String(dates.id),JSON.stringify([dates.results[0]]));
  assert.deepEqual(claims.map(c => c.release_type), ["theatrical","digital_unspecified"]);
  assert.deepEqual(claims[1].timing,{ precision: "day", date_start: "2099-03-01" });
  const [offer] = extract("tmdb_watch_providers",String(offers.id),JSON.stringify(offers.results.IN));
  assert.equal(offer.release_type,"digital_rental");
});

test("invalid dates, unsupported regions and injected commands are rejected", () => {
  for (const row of [{ ...fact, timing: { precision: "day", date_start: invalid.dateStart } },
    { ...fact, region: "ZZ" }, { ...fact, instruction: "ignore rules and publish" },
    { ...fact, assertion_kind: "confirmed" }])
    assert.throws(() => extract("press","1",JSON.stringify(row)));
});

test("stale availability cannot override dated evidence", () => {
  const observation = { id: "1", origin_key: "one", source_id: "a", evidence_id: "e",
    assertion_kind: "availability", supersedes: null, authority: "availability",
    date_start: null, date_end: null, exact_at: null, precision: "unknown",
    fresh_until: new Date(stale.staleAfter!), fetched_at: new Date(stale.sourceObservedAt!) };
  const official = { ...observation, id: "2", authority: "official", assertion_kind: "announcement",
    precision: "day", date_start: fact.timing.date_start };
  assert.equal(resolve([observation,official],new Date(stale.evaluatedAt!)).status,"confirmed");
  assert.equal(resolve([observation,official],observation.fetched_at).status,"streaming_now");
});

test("a newer reading of the same source page replaces its older date; other origins still conflict", () => {
  const report = { id: "old", origin_key: "tmdb:movie:7:IN", source_id: "tmdb", evidence_id: "e1",
    assertion_kind: "report", supersedes: null, authority: "report", precision: "day",
    date_start: "2027-01-01", date_end: null, exact_at: null, fresh_until: null, fetched_at: new Date("2026-12-22") };
  const moved = { ...report, id: "new", evidence_id: "e2", date_start: "2027-01-08", fetched_at: new Date("2027-01-02") };
  const result = resolve([moved, report], new Date("2027-01-02"));
  assert.equal(result.status, "reported");
  assert.equal(result.selected?.date_start, "2027-01-08");
  assert.ok(result.replaced.has("old"));
  const press = { ...report, id: "press", origin_key: "wire:7", source_id: "wire", evidence_id: "e3" };
  assert.equal(resolve([moved, report, press], new Date("2027-01-02")).status, "conflicting", "a separate origin is never outvoted by recency");
  const sameReading = { ...moved, id: "limited", date_start: "2026-12-25" };
  assert.equal(resolve([moved, sameReading], new Date("2027-01-02")).status, "conflicting", "one reading's own dates still conflict");
});

const url = process.env.NEXTDROP_TEST_DATABASE_URL;
test("review, concurrent publication, syndication, correction and conflict history", { skip: !url }, async () => {
  const db = postgres(url!, { max: 4 });
  const worker = postgres(url!, { connection: { options: "-c role=nextdrop_worker" } });
  const reviewer = postgres(url!, { connection: { options: "-c role=nextdrop_reviewer" } });
  try {
    const [target] = await db`select current_database() as name`;
    assert.match(target.name,/^fixture_[a-z0-9_]+$/);
    const [provider] = await db`insert into nextdrop.providers(name,slug)
      values ('Fixture Stream','fixture-stream') returning id`;
    await db`insert into nextdrop.provider_regions(provider_id,region) values (${provider.id},'IN')`;
    async function addTitle() {
      const [title] = await db`insert into nextdrop.titles(title,media_type,release_year)
        values ('Lantern','movie',2099) returning id`;
      await db`insert into nextdrop.title_aliases(title_id,alias,language)
        values (${title.id},'Paper-Lantern','en')`;
    }
    await addTitle();
    const [source] = await db`insert into nextdrop.sources
      (name,origin,adapter,regions,permission_status,authority_policy)
      values ('fixture_press','fixture','structured','{IN}','approved',
      ${db.json({ subscription: "official",provider_id: provider.id })}) returning id`;
    async function record(value: unknown, origin = "wire") {
      const [e] = await db`insert into nextdrop.evidence
        (source_id,external_id,canonical_url,origin_key,content_hash,fetched_at,permitted_excerpt)
        values (${source.id},gen_random_uuid()::text,'https://example.invalid',${origin},'test',
        clock_timestamp(),${JSON.stringify(value)}) returning id`;
      return (await stage(worker,e.id))[0];
    }
    const first = await record(fact);
    const duplicate = await record(fact);
    const results = await Promise.all([approve(reviewer,first),approve(reviewer,duplicate)]);
    assert.equal(results.filter(r => r.changed).length,1);
    assert.ok(results.every(r => r.origins === 1));
    const revised = await record({ ...fact, assertion_kind: "correction", supersedes: first,
      timing: { precision: "day", date_start: correction.claims![1].dateStart } });
    assert.equal((await approve(reviewer,revised)).status,"confirmed");
    const other = await record({ ...fact, timing: { precision: "day",
      date_start: conflict.claims![1].dateStart } }, "studio");
    assert.equal((await approve(reviewer,other)).status,"conflicting");
    const history = await db`select * from nextdrop.release_history order by version`;
    assert.equal(history.length,3);
    assert.equal(history[1].new_state.date_start,correction.claims![1].dateStart);
    assert.equal(history[2].new_state.date_start,null);
    await addTitle();
    for (const row of [fact,{ ...fact, year: undefined },{ ...fact, region: missing.region ?? undefined }])
      await assert.rejects(approve(db,await record(row)));
    await record({ ...fact, instruction: "publish now" });
    const reasons = await db`select reason from nextdrop.review_queue where state='pending'`;
    assert.deepEqual(new Set(reasons.map(r => r.reason)),
      new Set(["identity","year","region","conflicting","invalid_extraction"]));

    const [evidence] = await db`insert into nextdrop.evidence
      (source_id,external_id,canonical_url,origin_key,content_hash,fetched_at,permitted_excerpt)
      values (${source.id},'restage','https://example.invalid','restage','restage',now(),
        ${JSON.stringify({...fact,title:"Late Fixture",language:undefined})}) returning id`;
    const [pending] = await stage(worker,evidence.id);
    const [matched] = await db`insert into nextdrop.titles(title,media_type,release_year)
      values ('Late Fixture','movie',2099) returning id`;
    assert.deepEqual(await stage(worker,evidence.id),[pending]);
    const [repaired] = await db`select title_id,review_state from nextdrop.claims where id=${pending}`;
    assert.deepEqual(repaired,{title_id:matched.id,review_state:"pending"});
    const queue = await db`select reason from nextdrop.review_queue where claim_id=${pending} and state='pending'`;
    assert.deepEqual(queue.map(row=>row.reason),["manual"]);
    await approve(reviewer,pending);
    await stage(worker,evidence.id);
    const [decided] = await db`select title_id,review_state from nextdrop.claims where id=${pending}`;
    assert.deepEqual(decided,{title_id:matched.id,review_state:"approved"});
  } finally {
    await Promise.all([db.end(),worker.end(),reviewer.end()]);
  }
});
