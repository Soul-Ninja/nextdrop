begin;
create schema nextdrop;
set local search_path = nextdrop, pg_catalog;
create role nextdrop_worker nologin;
create role nextdrop_reviewer nologin;
create role nextdrop_reader nologin;
create domain country_code as text check (value = any(string_to_array(
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW', ' ')));
create type release_kind as enum ('theatrical','digital_rental','digital_purchase',
  'digital_unspecified','subscription','physical');

create table titles (
  id uuid primary key default gen_random_uuid(),
  tmdb_id bigint check (tmdb_id > 0),
  media_type text not null,
  title text not null,
  original_title text,
  release_year integer check (release_year between 1 and 9999),
  unique (media_type, tmdb_id)
);
create table title_aliases (
  id uuid primary key default gen_random_uuid(),
  title_id uuid not null references titles,
  alias text not null,
  language text,
  external_namespace text,
  external_id text,
  check ((external_namespace is null) = (external_id is null)),
  unique (external_namespace, external_id)
);
create index on title_aliases (lower(btrim(alias)));
create table providers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null
);
create table provider_regions (
  provider_id uuid references providers,
  region country_code,
  external_provider_id text,
  primary key (provider_id, region)
);
create table sources (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  origin text not null,
  adapter text not null,
  regions country_code[] not null default '{}',
  authority_policy jsonb not null default '{}',
  permission_status text not null default 'pending',
  attribution text,
  retention_policy text,
  enabled boolean not null default false,
  cursor text,
  last_success_at timestamptz,
  check (not enabled or (permission_status = 'approved' and retention_policy is not null))
);
create table evidence (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references sources,
  external_id text not null,
  canonical_url text not null,
  origin_key text not null,
  content_hash text not null,
  published_at timestamptz,
  updated_at timestamptz,
  fetched_at timestamptz not null,
  permitted_excerpt text,
  unique (source_id, external_id, content_hash)
);
create index on evidence (origin_key);
create table claims (
  id uuid primary key default gen_random_uuid(),
  evidence_id uuid not null references evidence,
  title_id uuid references titles,
  region country_code,
  release_type release_kind not null,
  provider_id uuid references providers,
  edition_key text,
  precision text not null,
  date_start date,
  date_end date,
  exact_at timestamptz,
  check (case precision
    when 'unknown' then num_nonnulls(date_start,date_end,exact_at) = 0
    when 'day' then date_start is not null and date_end is null and exact_at is null
    when 'month' then date_start is not null and extract(day from date_start) = 1
      and date_end is null and exact_at is null
    when 'range' then date_start is not null and date_end is not null
      and date_start <= date_end and exact_at is null
    when 'timestamp' then exact_at is not null and date_start is null and date_end is null
    else false end),
  check (isfinite(date_start) and isfinite(date_end) and isfinite(exact_at)),
  assertion_kind text not null check (assertion_kind in ('announcement','report','correction','availability')),
  excerpt text,
  extraction_version text not null,
  review_state text not null default 'pending' check (review_state in ('pending','approved','rejected')),
  claim_hash text not null,
  check (review_state <> 'approved' or (region is not null and title_id is not null)),
  unique (evidence_id, claim_hash, extraction_version)
);
create index on claims (title_id, region, release_type);
create table release_events (
  id uuid primary key default gen_random_uuid(),
  title_id uuid not null references titles,
  region country_code not null,
  release_type release_kind not null,
  provider_id uuid references providers,
  edition_key text check (edition_key <> '' and edition_key = btrim(edition_key)),
  status text not null check (status in ('confirmed','reported','conflicting','estimated','unknown','streaming_now')),
  precision text not null,
  date_start date,
  date_end date,
  exact_at timestamptz,
  check (case precision
    when 'unknown' then num_nonnulls(date_start,date_end,exact_at) = 0
    when 'day' then date_start is not null and date_end is null and exact_at is null
    when 'month' then date_start is not null and extract(day from date_start) = 1
      and date_end is null and exact_at is null
    when 'range' then date_start is not null and date_end is not null
      and date_start <= date_end and exact_at is null
    when 'timestamp' then exact_at is not null and date_start is null and date_end is null
    else false end),
  check (isfinite(date_start) and isfinite(date_end) and isfinite(exact_at)),
  selected_claim_id uuid references claims,
  last_verified_at timestamptz,
  version integer not null default 1 check (version > 0),
  published boolean not null default false,
  check (status <> 'streaming_now' or (release_type = 'subscription' and provider_id is not null)),
  check (status <> 'estimated' or precision = 'range'),
  check (status <> 'confirmed' or (precision <> 'unknown' and
    (release_type <> 'subscription' or provider_id is not null))),
  unique nulls not distinct (title_id, region, release_type, provider_id, edition_key)
);
create index on release_events (region,date_start);
create index on release_events (provider_id,region);
create table event_evidence (
  event_id uuid references release_events,
  claim_id uuid references claims,
  relationship text not null check (relationship in ('supports','conflicts','supersedes')),
  primary key (event_id,claim_id)
);
create table release_history (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references release_events,
  version integer not null,
  previous_state jsonb,
  new_state jsonb not null,
  reason text not null,
  evidence_refs uuid[] not null,
  created_at timestamptz not null default now(),
  unique (event_id,version)
);
create index on release_history (event_id,created_at);
create table ingestion_runs (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references sources,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  cursor_before text,
  cursor_after text,
  status text not null,
  counts jsonb not null default '{}',
  sanitized_error text
);
create index on ingestion_runs (source_id,started_at);
create table review_queue (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid references claims,
  event_id uuid references release_events,
  reason text not null,
  state text not null default 'pending',
  decision text,
  reviewed_at timestamptz,
  check (num_nonnulls(claim_id,event_id) > 0)
);
create index on review_queue (state);
create table estimator_rules (
  id uuid primary key default gen_random_uuid(),
  region country_code not null,
  distributor_key text not null,
  release_type release_kind not null,
  sample_size integer not null check (sample_size > 0),
  window_min_days integer not null check (window_min_days >= 0),
  window_max_days integer not null check (window_max_days >= window_min_days),
  model_version text not null,
  evaluated_at timestamptz not null
);

revoke all on schema nextdrop from public;
revoke all on all tables in schema nextdrop from public;
grant usage on schema nextdrop to nextdrop_worker, nextdrop_reviewer, nextdrop_reader;
do $$
declare
  relation regclass;
begin
  for relation in select oid from pg_class where relnamespace = 'nextdrop'::regnamespace and relkind = 'r'
  loop
    execute format('alter table %s enable row level security', relation);
    execute format('create policy internal on %s to nextdrop_worker, nextdrop_reviewer using (true) with check (true)', relation);
  end loop;
end $$;

grant select on all tables in schema nextdrop to nextdrop_worker, nextdrop_reviewer;
grant insert on titles, title_aliases, providers, provider_regions, evidence,
  ingestion_runs, review_queue to nextdrop_worker;
grant update (cursor,last_success_at) on sources to nextdrop_worker;
grant update (ended_at,cursor_after,status,counts,sanitized_error) on ingestion_runs to nextdrop_worker;
grant insert on claims to nextdrop_worker;
create policy pending_only on claims as restrictive for insert to nextdrop_worker
  with check (review_state = 'pending');
grant update (review_state) on claims to nextdrop_reviewer;
grant update (state,decision,reviewed_at) on review_queue to nextdrop_reviewer;
grant insert, update on release_events, event_evidence to nextdrop_reviewer;
grant insert on release_history to nextdrop_reviewer;

create view published_releases with (security_barrier = true) as
  select id, title_id, region, release_type, provider_id, edition_key, status,
    precision, date_start, date_end, exact_at, last_verified_at, version
  from release_events where published;
revoke all on published_releases from public;
grant select on published_releases to nextdrop_reader;
commit;
