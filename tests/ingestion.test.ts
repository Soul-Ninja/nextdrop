import assert from "node:assert/strict";
import test from "node:test";
import postgres from "postgres";
import { ingest } from "../src/lib/ingestion/runner";
import { request, publicAddress, retry } from "../src/lib/sources/http";
import { tmdb } from "../src/lib/sources/tmdb";
import dates from "./fixtures/synthetic/tmdb-release-dates.json";
import providers from "./fixtures/synthetic/tmdb-watch-providers.json";

const source = "00000000-0000-4000-8000-000000000002";
const ok = async () => ({ status: 200, body: JSON.stringify(dates), etag: '"one"' });

test("conditional reads retain validators and isolate Indian offers", async () => {
  const first = await tmdb(source, "tmdb_release_dates", [dates.id], "fake", ok).fetch(null);
  assert.doesNotMatch(first.items[0].permitted_excerpt!, /"US"/);
  const second = await tmdb(source, "tmdb_release_dates", [dates.id], "fake", async (_, headers) => {
    assert.equal(headers["If-None-Match"], '"one"');
    return { status: 304, body: "" };
  }).fetch(first.nextCursor);
  assert.deepEqual(second, { items: [], nextCursor: first.nextCursor });
  const page = await tmdb(source, "tmdb_watch_providers", [providers.id], "fake",
    async () => ({ status: 200, body: JSON.stringify(providers) })).fetch(null);
  assert.match(page.items[0].origin_key, /^justwatch:/);
  assert.doesNotMatch(page.items[0].permitted_excerpt!, /flatrate/);
});

test("reject malformed and mismatched payloads", async () => {
  for (const body of ["{", "{}", JSON.stringify({ ...dates, id: 1 }),
    JSON.stringify({ id: dates.id, results: [{}] })]) {
    await assert.rejects(tmdb(source, "tmdb_release_dates", [dates.id], "fake",
      async () => ({ status: 200, body })).fetch(null));
  }
});

test("bounded retries honor Retry-After and stop on permanent errors", async () => {
  const delays: number[] = [];
  const statuses = [429, 503, 200];
  await retry(async () => ({ status: statuses.shift()!, body: "", retry: "1" }),
    async ms => { delays.push(ms); });
  assert.deepEqual(delays, [1000, 1000]);
  for (const status of [401, 302, 503]) {
    let attempts = 0;
    await assert.rejects(retry(async () => {
      attempts++;
      return { status, body: "" };
    }, async () => {}));
    assert.equal(attempts, status === 503 ? 3 : 1);
  }
});

test("block private addresses and untrusted destinations before transport", () => {
  for (const ip of ["127.0.0.1","169.254.169.254","10.1.2.3","::1","::ffff:192.168.1.1"])
    assert.equal(publicAddress(ip), false);
  for (const url of ["https://localhost/", "http://api.themoviedb.org", "https://api.themoviedb.org.example/"])
    assert.throws(() => request(new URL(url), {}));
});

const database = process.env.NEXTDROP_TEST_DATABASE_URL;
test("Postgres worker replay, outage and failed writes preserve durable state", { skip: !database }, async () => {
  const db = postgres(database!, { max: 1 });
  process.env.TMDB_READ_ACCESS_TOKEN = "fixture-only";
  try {
    const [target] = await db`select current_database() as name,
      exists(select from nextdrop.sources) or exists(select from nextdrop.titles) as populated`;
    assert.match(target.name, /^fixture_[a-z0-9_]+$/);
    assert.equal(target.populated, false, "requires a fresh disposable database");
    await db`insert into nextdrop.sources (id,name,origin,adapter,regions,retention_policy,permission_status)
      values (${source},'tmdb_release_dates','themoviedb.org','api','{IN}','fixture','approved')`;
    assert.equal(await ingest(db, source, ok), "skipped");
    await db`update nextdrop.sources set enabled=true where id=${source}`;
    const [title] = await db`insert into nextdrop.titles (title,media_type,tmdb_id)
      values ('Fixture','movie',${dates.id}) returning id`;
    await db`insert into nextdrop.release_events (title_id,region,release_type,status,precision,date_start,published)
      values (${title.id},'IN','theatrical','confirmed','day','2099-02-15',true)`;
    await db`set role nextdrop_worker`;
    assert.equal(await ingest(db, source, ok), "success");
    const snapshot = async () => db`select cursor,last_success_at,
      (select count(*)::int from nextdrop.evidence where source_id=${source}) as total,
      (select version from nextdrop.release_events where title_id=${title.id} and published) as version
      from nextdrop.sources where id=${source}`;
    assert.equal(await ingest(db, source, ok), "success");
    const [before] = await snapshot();
    assert.equal(before.total, 1);
    assert.equal(before.version, 1);
    assert.equal(await ingest(db, source, async () => ({ status: 503, body: "secret" })), "failed");
    // Force a cursor write failure after the new evidence insert.
    const broken = structuredClone(dates);
    broken.results[0].release_dates[0].note = "changed";
    await db`reset role`;
    await db`create function nextdrop.fixture_fail() returns trigger language plpgsql as
      $$ begin raise exception 'fixture write failure'; end $$`;
    await db`create trigger fixture_failure before update on nextdrop.sources
      for each row when (new.id = '00000000-0000-4000-8000-000000000002')
      execute function nextdrop.fixture_fail()`;
    await db`set role nextdrop_worker`;
    assert.equal(await ingest(db, source, async () => ({
      status: 200, body: JSON.stringify(broken), etag: '"two"',
    })), "failed");
    assert.deepEqual((await snapshot())[0], before);
    const logs = await db`select sanitized_error from nextdrop.ingestion_runs
      where source_id=${source} and status='failed' order by started_at`;
    assert.deepEqual(logs.map(row => row.sanitized_error), ["fetch_or_validation","persistence"]);
  } finally {
    await db.end();
  }
});
