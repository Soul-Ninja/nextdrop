import postgres from "postgres";
import { week } from "../src/lib/public/calendar";
import { discoverIndia } from "../src/lib/sources/discover";
import { tmdb } from "../src/lib/sources/tmdb";
import { sourcePage } from "../src/lib/sources/adapter";
import { stage } from "../src/lib/verification/extract";

async function main() {
  const token = process.env.TMDB_READ_ACCESS_TOKEN;
  if (!token || !process.env.DATABASE_URL) throw new Error("Configuration missing");
  const db = postgres(process.env.DATABASE_URL,{max:2,connect_timeout:5});
  try {
    const [source] = await db`select id from nextdrop.sources where name='tmdb_release_dates'
      and enabled and adapter='api' and permission_status='approved' and 'IN'=any(regions)
      and origin='themoviedb.org'`;
    if (!source) throw new Error("TMDB discovery not enabled");
    const movies = await discoverIndia(token,week("IN").from);
    const counts = {discovered:movies.length,inserted:0,reused:0,staged:0,failed:0};
    for (const film of movies) {
      try {
        const [prior] = await db`select id from nextdrop.evidence
          where source_id=${source.id} and external_id=${String(film.id)}
          and fetched_at > now() - interval '12 hours' order by fetched_at desc limit 1`;
        if (prior) {
          counts.staged+=(await stage(db,prior.id)).length;
          counts.reused++;
          continue;
        }
        const page = sourcePage.parse(await tmdb(source.id,"tmdb_release_dates",[film.id],token).fetch(null));
        const item = page.items[0];
        if (!item || item.external_id!==String(film.id)) throw new Error("Missing release evidence");
        const year = Number(film.release_date.slice(0,4));
        const result = await db.begin(async tx=>{
          const added = await tx`insert into nextdrop.titles(media_type,tmdb_id,title,original_title,release_year)
            values ('movie',${film.id},${film.title},${film.original_title},${year})
            on conflict (media_type,tmdb_id) do nothing`;
          const evidence = {...item,canonical_url:"https://www.themoviedb.org/movie/"+film.id+"/releases"};
          await tx`insert into nextdrop.evidence ${tx(evidence)}
            on conflict (source_id,external_id,content_hash) do nothing`;
          const [saved] = await tx`select id from nextdrop.evidence where source_id=${source.id}
            and external_id=${item.external_id} and content_hash=${item.content_hash}`;
          return {added:added.count,id:saved.id};
        });
        counts.inserted+=result.added;
        counts.staged+=(await stage(db,result.id)).length;
      } catch (error) {
        counts.failed++;
        console.error("Failed TMDB ID",film.id,(error as {code?:string}).code ?? "validation or fetch");
      }
    }
    console.log(counts);
    if (counts.failed) process.exitCode=1;
  } finally {
    await db.end();
  }
}
main().catch(()=>{console.error("Discovery failed. Check source approval, credentials and database access.");process.exitCode=1;});
