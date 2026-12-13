begin;
drop policy restage_queue on nextdrop.review_queue;
revoke update (state) on nextdrop.review_queue from nextdrop_worker;
drop policy restage_pending on nextdrop.claims;
revoke update (title_id,provider_id,supersedes) on nextdrop.claims from nextdrop_worker;
commit;
