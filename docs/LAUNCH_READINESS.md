# NextDrop — Stage 7 Launch Readiness

**Date:** 2026-12-13 | **Commit:** `75340de` | **Status:** Pending owner sign-off (not deployed)

## 1. Architecture, security, and operations audit

| Control | Verified implementation | Status / gap |
|---|---|---|
| Server-only secrets | `READER_DATABASE_URL` ([read.ts](../src/lib/public/read.ts), [sitemap.ts](../src/app/sitemap.ts)), `DATABASE_URL` ([ingest.ts](../scripts/ingest.ts), [verify.ts](../scripts/verify.ts)), `TMDB_READ_ACCESS_TOKEN` ([runner.ts](../src/lib/ingestion/runner.ts)), `SITE_ORIGIN` ([seo.ts](../src/lib/public/seo.ts)). `read.ts` imports `server-only`; no `NEXT_PUBLIC_*` secrets exist. | Verified |
| Least-privilege DB roles & RLS | [001_foundation.up.sql](../migrations/001_foundation.up.sql), [003_public.up.sql](../migrations/003_public.up.sql), [004_seo.up.sql](../migrations/004_seo.up.sql): `public` revoked on schema/tables/views. RLS enabled on all base tables. `nextdrop_reader` has `SELECT` only on `security_barrier=true` views. `nextdrop_worker` has `pending_only` restrictive policy on `claims` and cannot write `release_events` or `release_history`. | Verified |
| SSRF & outbound fetch defenses | [http.ts](../src/lib/sources/http.ts): enforces `https://api.themoviedb.org` origin, no userinfo, `ipaddr.js` unicast check in custom DNS `lookup`, `agent: false`, no redirects, `10s` timeout, `2 MB` body limit, bounded retries (`<= 2`, `Retry-After <= 60s`). | Verified |
| Payload & query bounds | [api.ts](../src/lib/public/api.ts): strict query allowlist, rejects duplicate keys, `limit` `1..50`, `cursor` `<= 7` digits, `q <= 100` chars, UUID validation. [read.ts](../src/lib/public/read.ts): `connect_timeout: 4`, `statement_timeout: 5000`. | Verified |
| Rate limiting | No in-app rate limiter (in-memory state does not work across serverless instances). | **Gap:** Configure WAF/rate limits on `/api/*` at hosting/CDN edge before launch. |
| Sanitized logs | [runner.ts](../src/lib/ingestion/runner.ts) records only `phase` (`configuration`, `fetch_or_validation`, `persistence`) in `ingestion_runs.sanitized_error`. CLI scripts and API handlers emit generic errors without tokens or SQL details. | Verified |
| Stale-source monitoring | `sources.last_success_at`, `ingestion_runs.status`, and `release_events.stale_after` ([002_verification.up.sql](../migrations/002_verification.up.sql)) exist in schema. | **Gap:** Automated alert/notification job not yet wired. |

## 2. Operations runbook (stale-source checks, backup/restore, rollback)

### Stale-source and failure check (SQL)
Run periodically against the ops/reviewer connection:
```sql
-- Sources enabled with no success in > 24h (or never succeeded)
select id, name, last_success_at
from nextdrop.sources
where enabled and (last_success_at is null or last_success_at < now() - interval '24 hours');

-- Recent failed ingestion runs
select source_id, started_at, sanitized_error
from nextdrop.ingestion_runs
where status = 'failed' and started_at > now() - interval '24 hours'
order by started_at desc;
```

### Backup & restore procedure
1. **Logical backup (before migrations or deploys):**
   ```bash
   pg_dump --format=custom --no-owner --schema=nextdrop "$OWNER_DATABASE_URL" -f nextdrop-backup.dump
   ```
2. **Restore into a fresh disposable database.** The destination cluster needs the reader, worker and reviewer roles referenced by the migrations. Roles are cluster-wide. Use the destination schema owner for the restore and preserve object grants.
   ```bash
   pg_restore --exit-on-error --single-transaction --no-owner -d "$DISPOSABLE_DATABASE_URL" nextdrop-backup.dump
   ```
3. Verify row counts in `titles`, `evidence`, `claims`, `release_events`, and `release_history`. Check reader view access and denial on base tables. Check worker and reviewer privileges with [restore-grants.sql](../tests/restore-grants.sql) on the public and SEO fixtures. Archives originally exported with `--no-privileges` need those grants reapplied from the matching migrations.

### Rollback plan
- **Application rollback:** Re-deploy previous known-good commit (`75340de`) or rollback deployment in hosting dashboard.
- **Database schema rollback (only with owner approval; destructive):** Apply down-migrations in strict reverse order:
  1. [005_claim_restaging.down.sql](../migrations/005_claim_restaging.down.sql)
  2. [004_seo.down.sql](../migrations/004_seo.down.sql)
  3. [003_public.down.sql](../migrations/003_public.down.sql)
  4. [002_verification.down.sql](../migrations/002_verification.down.sql)
  5. [001_foundation.down.sql](../migrations/001_foundation.down.sql)

## 3. Prepared scheduling & deployment config (not active)

### Required environment variables
- **Web app (Vercel / Next.js):**
  - `READER_DATABASE_URL` (using `nextdrop_reader` role)
  - `SITE_ORIGIN` (production `https://...` origin; required for canonicals, `robots.txt` sitemap link, and indexing)
  - `TMDB_READ_ACCESS_TOKEN` (server-only; the home page hero reads popular upcoming films from TMDB, see [PUBLIC_UI.md](PUBLIC_UI.md))
- **Worker / cron (GitHub Actions / Node):**
  - `DATABASE_URL` (using `nextdrop_worker` role for `npm run ingest`, `nextdrop_reviewer` for `npm run verify`)
  - `TMDB_READ_ACCESS_TOKEN`

### Proposed GitHub Actions ingestion schedule (`.github/workflows/ingest.yml` — await owner approval before enabling)
```yaml
name: NextDrop Ingestion
on:
  workflow_dispatch:
  schedule:
    - cron: "0 */12 * * *" # Up to ten titles per source. Ten successful runs cover 100 titles.

jobs:
  ingest:
    runs-on: ubuntu-latest
    timeout-minutes: 30
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm ci
      - run: npm run ingest
        env:
          DATABASE_URL: ${{ secrets.WORKER_DATABASE_URL }}
          TMDB_READ_ACCESS_TOKEN: ${{ secrets.TMDB_READ_ACCESS_TOKEN }}
```

## 4. Release checklist & blockers for owner sign-off

### Checks at commit `75340de`
- `npm run lint`: passed (`0`)
- `npm run typecheck`: passed (`0`)
- `npm test`: `16` passed, `0` failed, `4` skipped (`NEXTDROP_TEST_DATABASE_URL`, `NEXTDROP_TEST_PUBLIC_URL`, `NEXTDROP_TEST_SEO_URL` unset)
- `npm run build`: passed (`0`)
- Production `next start` + Lighthouse `12.8.2` on `/in`: Performance `94`, Accessibility `100`, Best Practices `100`, SEO `66` (`is-crawlable` only failed because `READER_DATABASE_URL` was unset; all other SEO checks passed).

### Fixture follow-up

The restored fixture database passed the reader, worker and reviewer grants checks. All 20 tests passed, including HTTP and SEO checks against the restored database. Lint, typecheck and production build passed. Ten simulated scheduled runs reached all 100 titles through both adapters. The disabled-source CLI returned no outcomes.

### Blockers / owner decisions required before launch
1. **Database provisioning & migrations:** Provision production PostgreSQL/Supabase, apply `001`–`005`, and provision connections for `nextdrop_reader`/`nextdrop_worker`/`nextdrop_reviewer`. Rerun the integration checks against a disposable copy of the target environment.
2. **Production origin & hosting:** Set `SITE_ORIGIN` (`https://...`), configure edge rate limiting on `/api/*`, and verify TLS/HSTS + coarse country header (`x-vercel-ip-country` or equivalent).
3. **Source approval & retention:** Approve `tmdb_release_dates` / `tmdb_watch_providers` retention policy in `nextdrop.sources` before enabling scheduled `npm run ingest`.
4. **Live SEO & pilot sign-off:** Run Search Console / Rich Results Test on the deployed origin and sign off on pilot precision/coverage thresholds ([PILOT.md](PILOT.md)).
