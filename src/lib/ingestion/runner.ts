import type { Sql } from "postgres";
import { sourcePage, type SourceAdapter } from "../sources/adapter";
import { tmdb } from "../sources/tmdb";

export async function ingest(db: Sql, id: string, read?: Parameters<typeof tmdb>[4]) {
  return db.begin(async tx => {
    const [source] = await tx`
      select name, cursor from nextdrop.sources
      where id = ${id} and enabled and permission_status = 'approved'
        and 'IN' = any(regions) and adapter = 'api'
        and name in ('tmdb_release_dates','tmdb_watch_providers')
      for update skip locked`;
    if (!source) return "skipped";
    const [run] = await tx`
      insert into nextdrop.ingestion_runs (source_id, status, cursor_before)
      values (${id}, 'running', ${source.cursor}) returning id`;
    let phase = "configuration";
    try {
      const titles = await tx`
        select tmdb_id from nextdrop.titles where media_type = 'movie'
        and tmdb_id is not null order by tmdb_id`;
      const adapter: SourceAdapter = tmdb(id, source.name, titles.map(row => Number(row.tmdb_id)),
        process.env.TMDB_READ_ACCESS_TOKEN ?? "", read);
      phase = "fetch_or_validation";
      const page = sourcePage.parse(await adapter.fetch(source.cursor));
      phase = "persistence";
      await tx.savepoint(async sql => {
        let inserted = 0;
        for (const item of page.items) {
          if (item.source_id !== id) throw new Error("source mismatch");
          const result = await sql`insert into nextdrop.evidence ${sql(item)}
            on conflict (source_id, external_id, content_hash) do nothing`;
          inserted += result.count;
        }
        await sql`update nextdrop.sources set cursor = ${page.nextCursor},
          last_success_at = clock_timestamp() where id = ${id}`;
        await sql`update nextdrop.ingestion_runs set status = 'success', ended_at = clock_timestamp(),
          cursor_after = ${page.nextCursor}, counts = ${sql.json({ received: page.items.length, inserted })}
          where id = ${run.id}`;
      });
      return "success";
    } catch {
      await tx`update nextdrop.ingestion_runs set status = 'failed', ended_at = clock_timestamp(),
        cursor_after = cursor_before, sanitized_error = ${phase} where id = ${run.id}`;
      return "failed";
    }
  });
}

export const titlesPerSourceRun = 10;

export async function run(db: Sql, read?: Parameters<typeof tmdb>[4]) {
  const sources = await db`select id from nextdrop.sources where enabled and permission_status = 'approved'
    and name in ('tmdb_release_dates','tmdb_watch_providers')`;
  const results: string[] = [];
  for (let index = 0; index < sources.length; index += 2) {
    const batch = await Promise.all(sources.slice(index, index + 2).map(async row => {
      const outcomes: string[] = [];
      for (let attempt = 0; attempt < titlesPerSourceRun; attempt++) {
        const result = await ingest(db,row.id,read).catch(() => "failed");
        outcomes.push(result);
        if (result !== "success") break;
      }
      return outcomes;
    }));
    results.push(...batch.flat());
  }
  return results;
}
