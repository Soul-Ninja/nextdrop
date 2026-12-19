# NextDrop — Data sources and evidence policy

All entries are candidates from the pitch and planning discussion. The [Stage 0 India audit](STAGE_0_RESEARCH.md) records access, quotas, rights and precision. The [10-title India check](INDIA_COVERAGE_CHECK.md) records the TMDB retention review and what remains to compare live. Every entry in the [proposed registry](source-registry.proposed.json) defaults to disabled. Review permissions and explicit regional coverage before enabling an adapter.

| Candidate | Claim scope | Access approach | Poll target |
|---|---|---|---|
| TMDB | Identity, theatrical and digital dates, current provider hints | Official API | 12h |
| Watchmode / Streaming Availability API | Regional current availability, subscription vs rental | Licensed API | 6–12h |
| Netflix Tudum / Media Center / Netflix India | Official future announcements | Approved feeds/API or permitted public pages | 1h |
| Prime Video India / About Amazon India | Official announcements | Approved feeds/pages | 1h |
| JioHotstar, ZEE5, SonyLIV, Apple TV press | Official regional announcements | Approved feeds/pages | 1h |
| Official studio/distributor channels | Theatrical, VOD and OTT announcements | Approved press feeds/pages | 1h |
| Official YouTube channels | Trailer descriptions and announcements | Channel RSS or YouTube Data API; verify channel IDs | 30–60m |
| OTTplay, Filmibeat, Pinkvilla, Bollywood Hungama, Hindustan Times | Indian release reporting | Permitted RSS/API or public pages | 1–2h |
| Deadline, Variety, Hollywood Reporter | International reporting | Permitted feeds/pages | 1–2h |
| Google News RSS | Discovery only; trace original publisher | Validate feed access and terms | 1–2h |
| OMDb / Wikidata | Optional identity and metadata enrichment | API/query under applicable terms | Daily/on demand |
| Official social accounts | Optional early announcements | Authorized API/access only | TBD |
| Internal historical events | Estimated windows | Validated observed events | Daily |

## Registry and adapter contract
Record source ID, canonical origin, adapter type, regions, claim-specific authority, access method, permission status, attribution, quotas, retention policy, cursor, enabled flag and last success. Default disabled until reviewed. `fetch(cursor) -> items, nextCursor`; item includes external ID, canonical URL, origin key, published/updated/fetched timestamps, content hash and permitted excerpt. Persist cursor after durable writes. Use conditional requests, backoff and bounded concurrency.

## Verification and publication
Official explicit announcement supports confirmed future dates only for stated title/region/type/platform. Availability API supports present availability, not future dates. TMDB type 4 is digital, not necessarily subscription OTT. News supports reported status; independent corroboration strengthens it but does not turn it into official confirmation. Deduplicate syndication by original origin. Preserve all meaningful claims, including conflicts, but publish one update per distinct verified change; unsupported rumors remain internal. Explicit corrections supersede earlier claims with history. Never choose by recency or majority alone. Unknown is valid. Do not reproduce full articles or bypass access controls.

TMDB listings (owner decision, 20 December 2026): the public radar hero, the "Coming to cinemas" grid and /{region}/films/{tmdb id} pages show upcoming cinema dates read live from TMDB, labelled as TMDB listings and not verified. They are never written to the database, never shown as confirmed, carry only calendar dates (no times) with their country, and stay out of search indexes. Reviewed records remain the only source for confirmed, digital and subscription statuses.

## Pilot checklist
For each candidate verify access, permission, cost, rate limits, sample coverage, region/date precision, source identity and failure behavior. Capture permitted fixtures and audit extraction against original evidence. Measure coverage, precision, publication lag, false confirmations and correction rate. Disable sources with unresolved permission or reliability issues. See the audit for completed checks and the owner's remaining decisions.
