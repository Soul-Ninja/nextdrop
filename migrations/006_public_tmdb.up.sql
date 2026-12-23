-- Expose each title's TMDB id on the public views so release lists can show TMDB artwork and link to the
-- title page. Additive: the details view gains a trailing column; the updates view is rebuilt unchanged
-- apart from that column (it selects r.*, so it must be recreated).
begin;
drop view nextdrop.public_release_updates;
create or replace view nextdrop.public_release_details with (security_barrier=true) as
select r.*, t.title, t.release_year, p.name as provider,
  coalesce((
    select jsonb_agg(distinct e.canonical_url)
    from nextdrop.event_evidence l
    join nextdrop.claims c on c.id=l.claim_id
    join nextdrop.evidence e on e.id=c.evidence_id
    join nextdrop.sources s on s.id=e.source_id
    where l.event_id=r.id and c.review_state='approved'
      and s.permission_status='approved'
      and (l.relationship='supports' or r.status='conflicting')
      and e.canonical_url ~ '^https?://'
  ), '[]'::jsonb) as evidence_links,
  t.tmdb_id
from nextdrop.published_releases r
join nextdrop.titles t on t.id=r.title_id
left join nextdrop.providers p on p.id=r.provider_id;

create view nextdrop.public_release_updates with (security_barrier=true) as
select r.*, h.created_at as updated_at, h.id as update_id, h.version as update_version,
  h.new_state->>'status' as update_status
from nextdrop.public_release_details r
join nextdrop.release_history h on h.event_id=r.id
where h.version <= r.version;
revoke all on nextdrop.public_release_updates from public;
grant select on nextdrop.public_release_details, nextdrop.public_release_updates to nextdrop_reader;
commit;
