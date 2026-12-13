-- Apply only to a fresh disposable database after migrations 001 through 003.
begin;
set local search_path=nextdrop,pg_catalog;
insert into titles(id,title,media_type,release_year) values
 ('80300000-0000-4000-8000-000000000001','Fixture Lantern','movie',2026),
 ('80300000-0000-4000-8000-000000000002','Unpublished Fixture','movie',2026);
insert into providers(id,name,slug) values
 ('80300000-0000-4000-8000-000000000003','Fixture Cinema','fixture-cinema');
insert into release_events(id,title_id,region,release_type,provider_id,status,precision,date_start,last_verified_at,published)
values
 ('80300000-0000-4000-8000-000000000004','80300000-0000-4000-8000-000000000001','IN','digital_rental','80300000-0000-4000-8000-000000000003','confirmed','day',current_date,now(),true),
 ('80300000-0000-4000-8000-000000000005','80300000-0000-4000-8000-000000000001','US','subscription','80300000-0000-4000-8000-000000000003','reported','day',current_date,now(),true),
 ('80300000-0000-4000-8000-000000000006','80300000-0000-4000-8000-000000000002','IN','theatrical',null,'reported','day',current_date,now(),false),
 ('80300000-0000-4000-8000-000000000007','80300000-0000-4000-8000-000000000001','IN','theatrical',null,'reported','day',current_date+1,now(),true);
insert into sources(id,name,origin,adapter,permission_status) values
 ('80300000-0000-4000-8000-000000000008','public_fixture','example.invalid','fixture','approved');
insert into evidence(id,source_id,external_id,canonical_url,origin_key,content_hash,fetched_at,permitted_excerpt)
values ('80300000-0000-4000-8000-000000000009','80300000-0000-4000-8000-000000000008','1',
  'https://example.invalid/announcement','fixture','1',now(),'PRIVATE TEST EXCERPT');
insert into claims(id,evidence_id,title_id,region,release_type,provider_id,precision,date_start,assertion_kind,
  review_state,extraction_version,claim_hash) values
 ('80300000-0000-4000-8000-000000000010','80300000-0000-4000-8000-000000000009',
  '80300000-0000-4000-8000-000000000001','IN','digital_rental',
  '80300000-0000-4000-8000-000000000003','day',current_date,'announcement','approved','1','1');
insert into event_evidence values
 ('80300000-0000-4000-8000-000000000004','80300000-0000-4000-8000-000000000010','supports');
insert into release_history(event_id,version,new_state,reason,evidence_refs)
select id,1,jsonb_build_object('status',status),'fixture','{}' from release_events;
commit;
