import "server-only";
import postgres from "postgres";
import { usableLink, type Release, type Title, type Update } from "./domain";
import { calendarZone } from "./calendar";
import { spotlightTitles } from "./spotlight";

let connection: ReturnType<typeof postgres> | undefined;
function db() {
  if (!process.env.PUBLIC_DATABASE_URL) throw new Error("Public database unavailable");
  return connection ??= postgres(process.env.PUBLIC_DATABASE_URL, {max: 5, connect_timeout: 4, connection: {statement_timeout: 5000}});
}

type Query = {region: string; limit: number; cursor: number};
function page<T>(rows: T[], q: Query) {
  return {items: rows.slice(0,q.limit), nextCursor: rows.length > q.limit ? String(q.cursor+q.limit) : null};
}

function clean<T extends Release>(row: T): T {
  return {...row,
    exact_at: row.exact_at ? new Date(row.exact_at).toISOString() : null,
    last_verified_at: row.last_verified_at ? new Date(row.last_verified_at).toISOString() : null,
    evidence_links: row.evidence_links.filter(usableLink),
  };
}

export async function titles(q: Query, term = "") {
  return page(await db()<Title[]>`select distinct title_id as id,title,release_year
    from nextdrop.public_release_details where region=${q.region}
    and strpos(lower(title),lower(${term}))>0 order by title,id
    limit ${q.limit + 1} offset ${q.cursor}`,q);
}

export async function title(q: Query, id: string) {
  const sql = db();
  const [movie] = await sql<Title[]>`select title_id as id,title,release_year
    from nextdrop.public_release_details where region=${q.region} and title_id=${id} limit 1`;
  return movie ? {title:movie, ...await releases(q,{id})} : null;
}

export async function releases(q: Query, filter: {id?: string; from?: string; to?: string; provider?: string} = {}) {
  const sql = db();
  const zone = calendarZone(q.region);
  const rows = await sql<Release[]>`select r.*,date_start::text,date_end::text from nextdrop.public_release_details r
    where region=${q.region}
    ${filter.id ? sql`and title_id=${filter.id}` : sql``}
    ${filter.provider ? sql`and provider_id=${filter.provider}` : sql``}
    ${filter.from ? sql`and coalesce(date_end, case when precision='month'
      then (date_start + interval '1 month' - interval '1 day')::date end, date_start,
      (exact_at at time zone ${zone})::date) >= ${filter.from}::date` : sql``}
    ${filter.to ? sql`and coalesce(date_start,(exact_at at time zone ${zone})::date) <= ${filter.to}::date` : sql``}
    order by coalesce(date_start,(exact_at at time zone ${zone})::date) asc nulls last,id
    limit ${q.limit+1} offset ${q.cursor}`;
  return page(rows.map(clean),q);
}

export async function updates(q: Query) {
  const rows = await db()<Update[]>`select r.*,date_start::text,date_end::text,
    r.updated_at::text from nextdrop.public_release_updates r where region=${q.region}
    order by r.updated_at desc,r.update_id desc limit ${q.limit+1} offset ${q.cursor}`;
  return page(rows.map(clean),q);
}

export async function platforms(region: string) {
  return db()<{id:string;name:string}[]>`select distinct provider_id as id,provider as name
    from nextdrop.public_release_details where region=${region} and provider_id is not null order by name,id`;
}

export async function movieSeo(region:string,id:string) {
  const [row] = await db()<{canonical_region:string}[]>`select canonical_region from nextdrop.public_movie_seo
    where title_id=${id} and region=${region}`;
  return row?.canonical_region;
}

export async function regionalSeo(region:string,cursor:number) {
  const sql = db();
  const [hub] = await sql<{title_count:number}[]>`select title_count from nextdrop.public_region_seo
    where region=${region}`;
  const q = {region,limit:24,cursor};
  const rows = await sql<Title[]>`select title_id as id,title,release_year from nextdrop.public_movie_seo
    where region=${region} and canonical_region=region order by title,id
    limit ${q.limit+1} offset ${q.cursor}`;
  return {eligible:Boolean(hub),...page(rows,q)};
}

export async function sitemapPages() {
  return db()<{region:string; title_id:string|null}[]>`
    select region,null::uuid as title_id from nextdrop.public_region_seo
    union all
    select region,title_id from nextdrop.public_movie_seo where canonical_region=region
    order by region,title_id nulls first limit 50000`;
}

export async function featuredReleases(region:string) {
  const sql = db();
  const rows = await sql<Release[]>`select r.*,date_start::text,date_end::text
    from nextdrop.public_release_details r
    where region=${region} and release_type='theatrical' and lower(title) in ${sql(spotlightTitles)}
    order by title_id,id`;
  return rows.map(clean);
}
