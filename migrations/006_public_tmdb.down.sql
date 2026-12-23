-- Restores the 003 view shapes (without tmdb_id). Views only; no data is touched.
begin;
drop view nextdrop.public_release_updates;
drop view nextdrop.public_movie_seo cascade;
drop view nextdrop.public_release_details;
commit;
\i migrations/003_public.up.sql
\i migrations/004_seo.up.sql
