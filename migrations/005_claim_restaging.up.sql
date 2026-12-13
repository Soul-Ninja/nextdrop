begin;
grant update (title_id,provider_id,supersedes) on nextdrop.claims to nextdrop_worker;
create policy restage_pending on nextdrop.claims as restrictive for update to nextdrop_worker
  using (review_state='pending') with check (review_state='pending');
grant update (state) on nextdrop.review_queue to nextdrop_worker;
create policy restage_queue on nextdrop.review_queue as restrictive for update to nextdrop_worker
  using (claim_id is not null and state in ('pending','superseded'))
  with check (claim_id is not null and state in ('pending','superseded'));
commit;
