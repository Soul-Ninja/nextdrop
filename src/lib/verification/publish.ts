import type { Sql } from "postgres";

type Claim = {
  id: string; evidence_id: string; source_id: string; origin_key: string;
  assertion_kind: string; supersedes: string | null; authority: string;
  precision: string; date_start: string | null; date_end: string | null;
  exact_at: Date | null; fresh_until: Date | null; fetched_at: Date;
};

function timingKey(c: Claim) {
  return JSON.stringify([c.precision,c.date_start,c.date_end,c.exact_at]);
}

export function resolve(rows: Claim[], now: Date) {
  const replaced = new Set(rows.map(c => c.supersedes));
  const originals = rows.filter(c => replaced.has(c.id));
  for (const claim of rows) {
    if (!claim.supersedes && originals.some(original =>
      original.origin_key === claim.origin_key && timingKey(original) === timingKey(claim)))
      replaced.add(claim.id);
  }
  // A newer reading of the same source page replaces that page's older reading (TMDB moved its own date);
  // different origins still weigh against each other. Claims from one reading never replace each other.
  const latest = new Map<string, Claim>();
  for (const c of rows) {
    const key = c.source_id + "\u0000" + c.origin_key, prior = latest.get(key);
    if (c.authority === "report" && (!prior || c.fetched_at > prior.fetched_at)) latest.set(key, c);
  }
  for (const c of rows) {
    const newest = latest.get(c.source_id + "\u0000" + c.origin_key);
    if (c.authority === "report" && !c.supersedes && newest && newest.evidence_id !== c.evidence_id
      && newest.fetched_at > c.fetched_at) replaced.add(c.id);
  }
  const active = rows.filter(c => !replaced.has(c.id));
  const live = active.filter(c => c.authority === "availability" && c.fresh_until &&
    c.fetched_at <= now && c.fresh_until > now);
  const official = active.filter(c => c.authority === "official");
  const leading = official.length ? official : active.filter(c => c.authority === "report");
  const conflict = new Set(leading.map(timingKey)).size > 1;
  const selected = conflict ? null : leading[0] ?? live[0] ?? null;
  const status = conflict ? "conflicting" : live.length ? "streaming_now"
    : official.length ? "confirmed" : leading.length ? "reported" : "unknown";
  const supporting = active.filter(c => live.includes(c) ||
    (selected && timingKey(c) === timingKey(selected)));
  return { selected, status, supporting, replaced, live: live[0],
    origins: new Set(supporting.map(c => c.origin_key)).size };
}

// Explicit reviewer action. Serialize even the first insert for a title.
export async function approve(db: Sql, claimId: string) {
  return db.begin(async tx => {
    const [identity] = await tx`select title_id from nextdrop.claims where id=${claimId}`;
    if (!identity?.title_id) throw new Error("claim needs identity or evidence review");
    await tx`select pg_advisory_xact_lock(hashtextextended(${identity.title_id},0))`;
    const [key] = await tx`select * from nextdrop.claims where id=${claimId} for update`;
    const [review] = await tx`select state,decision from nextdrop.review_queue
      where claim_id=${claimId} and reason='manual'`;
    if (key?.title_id !== identity.title_id || !(
      (key.review_state === "pending" && review?.state === "pending") ||
      (key.review_state === "approved" && review?.state === "resolved" && review.decision === "approved")
    )) throw new Error("claim needs identity or evidence review");
    const rows = await tx<Claim[]>`
      select c.id,c.evidence_id,e.source_id,e.origin_key,c.assertion_kind,c.supersedes,
        c.precision,c.date_start::text,c.date_end::text,c.exact_at,e.fetched_at,
        case
          when s.name='tmdb_release_dates' and c.assertion_kind='report'
            and c.release_type in ('theatrical','digital_unspecified','physical') then 'report'
          when c.assertion_kind='availability' and c.release_type='subscription'
            and s.authority_policy->>'subscription'='availability' then 'availability'
          when s.name like 'tmdb_%' then null
          when c.assertion_kind in ('announcement','correction')
            and s.authority_policy->>c.release_type::text='official'
            and (c.provider_id is null or s.authority_policy->>'provider_id'=c.provider_id::text)
            then 'official'
          when c.assertion_kind='report' and s.authority_policy->>c.release_type::text='report'
            then 'report'
        end as authority,
        e.fetched_at + (s.authority_policy->>'fresh_hours')::int * interval '1 hour' as fresh_until
      from nextdrop.claims c join nextdrop.evidence e on e.id=c.evidence_id
      join nextdrop.sources s on s.id=e.source_id
      where c.title_id=${key.title_id} and c.region=${key.region}
        and c.release_type=${key.release_type} and c.provider_id is not distinct from ${key.provider_id}
        and c.edition_key is not distinct from ${key.edition_key}
        and (c.review_state='approved' or c.id=${claimId})
        and s.permission_status='approved' and c.region=any(s.regions)
        and c.excerpt=e.permitted_excerpt order by e.fetched_at desc,c.id`;
    const candidate = rows.find(c => c.id === claimId);
    if (!candidate?.authority) throw new Error("unsupported authority");
    if (candidate.supersedes && !rows.some(c => c.id === candidate.supersedes &&
      c.source_id === candidate.source_id && c.authority === "official" &&
      c.id !== candidate.id && c.fetched_at <= candidate.fetched_at))
      throw new Error("invalid correction");
    const now = new Date();
    const result = resolve(rows,now);
    if (candidate.authority === "availability" && !result.supporting.includes(candidate))
      throw new Error("stale observation");
    const { selected, status, supporting, replaced, live } = result;
    await tx`update nextdrop.claims set review_state='approved' where id=${claimId}`;
    await tx`update nextdrop.review_queue set state='resolved',decision='approved',reviewed_at=now()
      where claim_id=${claimId} and reason='manual' and state='pending'`;
    const [old] = await tx`select *,date_start::text as start_day,date_end::text as end_day
      from nextdrop.release_events where title_id=${key.title_id} and region=${key.region}
      and release_type=${key.release_type} and provider_id is not distinct from ${key.provider_id}
      and edition_key is not distinct from ${key.edition_key} for update`;
    const state = {
      status, precision: selected?.precision ?? "unknown", date_start: selected?.date_start ?? null,
      date_end: selected?.date_end ?? null, exact_at: selected?.exact_at ?? null,
    };
    const previous = old ? { status: old.status, precision: old.precision,
      date_start: old.start_day, date_end: old.end_day, exact_at: old.exact_at } : null;
    const changed = !old?.published || JSON.stringify(previous) !== JSON.stringify(state);
    const projection = {
      ...state, published: true, selected_claim_id: selected?.id ?? null,
      stale_after: live?.fresh_until ?? null, last_verified_at: live?.fetched_at ?? selected?.fetched_at ?? now,
      version: (old?.version ?? 0) + Number(changed),
    };
    const [event] = old
      ? await tx`update nextdrop.release_events set ${tx(projection)} where id=${old.id} returning id`
      : await tx`insert into nextdrop.release_events ${tx({ ...projection, title_id: key.title_id,
          region: key.region, release_type: key.release_type, provider_id: key.provider_id,
          edition_key: key.edition_key })} returning id`;
    for (const c of rows) {
      const relation = replaced.has(c.id) ? "supersedes" : supporting.includes(c) ? "supports" : "conflicts";
      await tx`insert into nextdrop.event_evidence (event_id,claim_id,relationship)
        values (${event.id},${c.id},${relation})
        on conflict (event_id,claim_id) do update set relationship=excluded.relationship`;
    }
    if (status === "conflicting") {
      await tx`insert into nextdrop.review_queue(event_id,reason)
        values (${event.id},'conflicting') on conflict do nothing`;
    } else {
      await tx`update nextdrop.review_queue set state='resolved', reviewed_at=now(), decision='resolved'
        where event_id=${event.id} and reason='conflicting' and state='pending'`;
    }
    if (changed) await tx`insert into nextdrop.release_history
      (event_id,version,previous_state,new_state,reason,evidence_refs)
      values (${event.id},${projection.version},${previous && tx.json(previous)},${tx.json(state)},
        ${candidate.supersedes ? "correction" : status},${rows.map(c => c.evidence_id)})`;
    return { status, changed, origins: result.origins };
  });
}
