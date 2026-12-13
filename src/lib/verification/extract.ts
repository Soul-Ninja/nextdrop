import { createHash } from "node:crypto";
import type { Sql } from "postgres";
import { z } from "zod";
import { region, releaseType, timing, timestamp } from "../domain/release";

const text = z.string().trim().min(1).max(300);
const fact = z.strictObject({
  title: text.optional(), year: z.int().positive().max(9999).optional(),
  language: text.optional(), external: z.strictObject({ namespace: text, id: text }).optional(),
  region: region.optional(), provider: text.optional(), providerCode: text.optional(),
  edition: text.optional(), release_type: releaseType, timing,
  assertion_kind: z.enum(["announcement","report","correction","availability"]),
  supersedes: z.uuid().optional(),
}).refine(row => (row.assertion_kind === "correction") === Boolean(row.supersedes))
  .refine(row => (row.assertion_kind === "availability") === (row.timing.precision === "unknown"));
type Fact = z.infer<typeof fact>;

const dateRows = z.array(z.object({
  iso_3166_1: z.literal("IN"),
  release_dates: z.array(z.object({ type: z.int().min(1).max(6), release_date: timestamp })),
}));
const offer = z.object({ provider_id: z.int().positive(), provider_name: text });
const types = { flatrate: "subscription", rent: "digital_rental", buy: "digital_purchase" } as const;

export function extract(name: string, externalId: string, excerpt: string): Fact[] {
  const raw = JSON.parse(excerpt);
  const external = { namespace: "tmdb", id: externalId };
  if (name === "tmdb_release_dates") {
    const kinds = new Map([[2,"theatrical"],[3,"theatrical"],[4,"digital_unspecified"],[5,"physical"]]);
    return dateRows.parse(raw).flatMap(row => row.release_dates.filter(d => kinds.has(d.type))
      .map(d => fact.parse({
        external, region: row.iso_3166_1, release_type: kinds.get(d.type), assertion_kind: "report",
        timing: { precision: "day", date_start: d.release_date.slice(0,10) },
      })));
  }
  if (name === "tmdb_watch_providers") {
    if (raw === null) return [];
    const data = z.object({ link: z.httpUrl(), flatrate: z.array(offer).optional(),
      rent: z.array(offer).optional(), buy: z.array(offer).optional() }).parse(raw);
    return (Object.keys(types) as (keyof typeof types)[]).flatMap(key =>
      (data[key] ?? []).map(item => fact.parse({
        external, region: "IN", providerCode: String(item.provider_id),
        release_type: types[key], assertion_kind: "availability", timing: { precision: "unknown" },
      })));
  }
  return [fact.parse(raw)];
}

export const normalize = (s: string) => s.normalize("NFKC").toLowerCase()
  .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

export async function stage(db: Sql, evidenceId: string) {
  return db.begin(async tx => {
    const [e] = await tx`select e.*, s.name, s.regions::text[] as markets
      from nextdrop.evidence e join nextdrop.sources s on s.id=e.source_id
      where e.id=${evidenceId} and s.permission_status='approved'`;
    if (!e) throw new Error("missing approved evidence");
    let facts: Fact[];
    try {
      facts = extract(e.name, e.external_id, e.permitted_excerpt);
    } catch {
      await tx`insert into nextdrop.review_queue(evidence_id,reason)
        values (${evidenceId},'invalid_extraction') on conflict do nothing`;
      return [];
    }
    const ids: string[] = [];
    for (const f of facts) {
      const external = f.external;
      const candidates = await tx`select t.id,t.release_year,t.title,a.alias,a.language,
        a.external_namespace,a.external_id,t.tmdb_id from nextdrop.titles t
        left join nextdrop.title_aliases a on t.id=a.title_id
        where t.media_type='movie' and (${external === undefined} or
          (${external?.namespace ?? null}::text='tmdb' and t.tmdb_id::text=${external?.id ?? null})
          or (a.external_namespace=${external?.namespace ?? null} and a.external_id=${external?.id ?? null}))`;
      const matches = candidates.filter(t => external || (f.title && normalize(f.title) &&
        t.release_year === f.year && (f.language
          ? t.language === f.language && t.alias && normalize(t.alias) === normalize(f.title)
          : [t.title,t.alias].some(name => name && normalize(name) === normalize(f.title!)))));
      const titles = new Set(matches.map(t => t.id));
      const title = titles.size === 1 ? matches[0] : null;
      const providers = await tx`select p.id,p.name,p.slug,r.external_provider_id
        from nextdrop.providers p join nextdrop.provider_regions r on p.id=r.provider_id
        where r.region=${f.region ?? null}`;
      const found = providers.filter(p => f.providerCode ? p.external_provider_id === f.providerCode :
        f.provider && normalize(f.provider) && [p.name,p.slug].some(n => normalize(n) === normalize(f.provider!)));
      const provider = found.length === 1 ? found[0].id : null;
      const [target] = f.supersedes ? await tx`select id from nextdrop.claims where id=${f.supersedes}` : [];
      const reason = f.supersedes && !target ? "correction_target"
        : !f.region || !e.markets.includes(f.region) ? "region"
        : !external && !f.year ? "year"
        : !title || !title.release_year || (f.year && title.release_year !== f.year) ? "identity"
        : !provider && (f.provider || f.providerCode || f.release_type === "subscription") ? "provider"
        : "manual";
      const hash = createHash("sha256").update(JSON.stringify(f)).digest("hex");
      const claim = {
        evidence_id: evidenceId, title_id: title?.id ?? null, region: f.region ?? null,
        provider_id: provider, edition_key: f.edition ?? null, release_type: f.release_type,
        ...f.timing, assertion_kind: f.assertion_kind, excerpt: e.permitted_excerpt,
        extraction_version: "1", claim_hash: hash, supersedes: target?.id ?? null,
      };
      await tx`insert into nextdrop.claims ${tx(claim)} on conflict do nothing`;
      const [saved] = await tx`select id from nextdrop.claims where evidence_id=${evidenceId}
        and claim_hash=${hash} and extraction_version='1'`;
      ids.push(saved.id);
      // The update locks pending claims against concurrent reviewer decisions.
      const [pending] = await tx`update nextdrop.claims set title_id=${claim.title_id},
        provider_id=${claim.provider_id},supersedes=${claim.supersedes}
        where id=${saved.id} and review_state='pending' returning id`;
      if (!pending) continue;
      await tx`update nextdrop.review_queue set state='superseded'
        where claim_id=${saved.id} and state='pending' and reason<>${reason}`;
      await tx`insert into nextdrop.review_queue(claim_id,reason) values (${saved.id},${reason})
        on conflict (claim_id,reason) where claim_id is not null
        do update set state='pending' where review_queue.state='superseded'`;
    }
    return ids;
  });
}
