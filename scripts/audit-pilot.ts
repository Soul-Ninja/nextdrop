import postgres from "postgres";
import primary from "../tests/fixtures/pilot/primary.json";

async function audit(db: postgres.Sql) {
  const coverage = await db`select s.name,count(distinct c.title_id)::int as covered,
    (select count(*)::int from nextdrop.titles where media_type='movie') as cohort
    from nextdrop.sources s left join nextdrop.evidence e on e.source_id=s.id
    left join nextdrop.claims c on c.evidence_id=e.id and c.region='IN'
    group by s.id order by s.name`;
  const [runs] = await db`with totals as (
    select count(*)::int as attempts,count(*) filter(where status='failed')::int as failures,
      sum((counts->>'received')::int)::int as received,
      sum((counts->>'inserted')::int)::int as inserted from nextdrop.ingestion_runs)
    select *,received-inserted as duplicates,
      round((received-inserted)::numeric/nullif(received,0),4) as duplicate_rate from totals`;
  const [events] = await db`select count(*)::int as published,
    count(*) filter(where status='conflicting')::int as conflicts,
    count(*) filter(where status='streaming_now' and (stale_after is null or stale_after<=now()))::int as stale
    from nextdrop.release_events where region='IN' and published`;
  const [lag] = await db`with first_seen as (
    select h.id,h.created_at,min(e.fetched_at) as discovered from nextdrop.release_history h
      join nextdrop.release_events r on r.id=h.event_id
      join nextdrop.evidence e on e.id=any(h.evidence_refs)
      where r.region='IN' and h.version=1 group by h.id)
    select count(*)::int as samples,
      round(avg(extract(epoch from created_at-discovered)),3) as mean_seconds from first_seen`;
  const confirmations = await db`select t.title,t.release_year,r.edition_key,p.name,r.release_type,
    r.date_start::text,r.precision from nextdrop.release_events r
    join nextdrop.titles t on t.id=r.title_id left join nextdrop.providers p on p.id=r.provider_id
    where r.published and r.status='confirmed' and r.region='IN'`;
  let checked = 0;
  let correct = 0;
  for (const row of confirmations) {
    const sample = primary.find(s => s.title === row.title && s.year === row.release_year &&
      s.edition === row.edition_key && s.provider === row.name && s.release_type === row.release_type);
    if (!sample) continue;
    checked++;
    if (sample.date === row.date_start && row.precision === "day") correct++;
  }
  const [review] = await db`select count(*)::int as pending,
    count(*) filter(where reason='conflicting')::int as unresolved_conflicts
    from nextdrop.review_queue where state='pending'`;
  console.log(JSON.stringify({coverage,runs,events,lag,review,confirmed:confirmations.length,
    checked, verifiedDatePrecision: checked ? correct / checked : null,
    falseConfirmations: checked ? checked - correct : null},null,2));
}

const url = process.env.PILOT_DATABASE_URL;
if (!url) throw new Error("Set PILOT_DATABASE_URL to a dedicated India pilot database");
const db = postgres(url,{max:1});
audit(db).finally(() => db.end());
