begin;
set local search_path = nextdrop, pg_catalog;
alter table claims add column supersedes uuid references claims;
alter table review_queue add column evidence_id uuid references evidence;
alter table review_queue drop constraint review_queue_check;
alter table review_queue add constraint review_queue_check
  check (num_nonnulls(claim_id,event_id,evidence_id) > 0);
create unique index review_evidence_once on review_queue(evidence_id,reason) where evidence_id is not null;
create unique index review_claim_once on review_queue(claim_id,reason) where claim_id is not null;
create unique index review_event_once on review_queue(event_id,reason) where event_id is not null and state='pending';
grant insert on review_queue to nextdrop_reviewer;
alter table release_events add column stale_after timestamptz;
create or replace view published_releases with (security_barrier=true) as
  select id,title_id,region,release_type,provider_id,edition_key,
    case when status='streaming_now' and (stale_after is null or stale_after <= now())
      then 'unknown' else status end as status,
    precision,date_start,date_end,exact_at,last_verified_at,version
  from release_events where published;
commit;
