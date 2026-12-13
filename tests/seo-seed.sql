-- Apply after public-seed.sql on a fresh fixture database with migration 004.
begin;
set local search_path=nextdrop,pg_catalog;
insert into titles(id,title,media_type,release_year)
values ('80400000-0000-4000-8000-000000000001','Fixture Evening','movie',2026);
insert into release_events(id,title_id,region,release_type,provider_id,status,precision,date_start,last_verified_at,published)
values
 ('80400000-0000-4000-8000-000000000002','80400000-0000-4000-8000-000000000001','IN','theatrical',null,'confirmed','day',current_date,now(),true),
 ('80400000-0000-4000-8000-000000000003','80300000-0000-4000-8000-000000000001','GB','digital_rental','80300000-0000-4000-8000-000000000003','confirmed','day',current_date,now(),true),
 ('80400000-0000-4000-8000-000000000004','80300000-0000-4000-8000-000000000001','CA','digital_rental','80300000-0000-4000-8000-000000000003','confirmed','day',current_date+1,now(),true);
insert into claims(id,evidence_id,title_id,region,release_type,provider_id,precision,date_start,assertion_kind,
  review_state,extraction_version,claim_hash)
select gen_random_uuid(),'80300000-0000-4000-8000-000000000009',title_id,region,release_type,
  provider_id,precision,date_start,'announcement','approved','1',id::text
from release_events where id in ('80400000-0000-4000-8000-000000000002',
  '80400000-0000-4000-8000-000000000003','80400000-0000-4000-8000-000000000004');
insert into event_evidence
select claim_hash::uuid,id,'supports' from claims where claim_hash like '80400000-%';
commit;
