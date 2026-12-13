begin;

create view nextdrop.public_movie_seo with (security_barrier=true) as
with regional as (
  select r.title_id,r.region,r.title,r.release_year,
    jsonb_agg(distinct fact.value order by fact.value) as signature
  from nextdrop.public_release_details r
  cross join lateral (select jsonb_build_array(r.release_type,r.provider_id,r.edition_key,
    r.precision,r.date_start,r.date_end,r.exact_at) as value) fact
  where r.status='confirmed' and r.last_verified_at is not null and r.release_year is not null
    and r.precision in ('day','month','range','timestamp')
    and exists (
      select from jsonb_array_elements_text(r.evidence_links) as links(url)
      where links.url ~ '^https?://[A-Za-z0-9.-]+(:[0-9]+)?([/?#]|$)'
    )
  group by r.title_id,r.region,r.title,r.release_year
)
select title_id,region,title,release_year,
  first_value(region) over (
    partition by title_id,signature order by (region='IN') desc,region
  ) as canonical_region
from regional;

create view nextdrop.public_region_seo with (security_barrier=true) as
select region,count(*)::int as title_count
from nextdrop.public_movie_seo
where canonical_region=region
group by region
having count(*) >= 2;

revoke all on nextdrop.public_movie_seo,nextdrop.public_region_seo from public;
grant select on nextdrop.public_movie_seo,nextdrop.public_region_seo to nextdrop_reader;
commit;
