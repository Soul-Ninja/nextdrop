begin;
set local search_path = nextdrop, pg_catalog;
create or replace view published_releases with (security_barrier=true) as
  select id,title_id,region,release_type,provider_id,edition_key,status,
    precision,date_start,date_end,exact_at,last_verified_at,version
  from release_events where published;
alter table release_events drop column stale_after;
revoke insert on review_queue from nextdrop_reviewer;
drop index review_event_once, review_claim_once, review_evidence_once;
alter table review_queue drop constraint review_queue_check;
-- Fail atomically if evidence-only reviews still need to be archived.
alter table review_queue add constraint review_queue_check check (num_nonnulls(claim_id,event_id)>0);
alter table review_queue drop column evidence_id;
alter table claims drop column supersedes;
commit;
