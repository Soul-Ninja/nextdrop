# Stage 0 offline fixtures

Fixtures are test inputs only. No fixture supplies current playback evidence or belongs in a public release projection.

| Fixture | Provenance | Offline check |
| --- | --- | --- |
| [Wikidata search](wikidata/rrr-search.json) | Actual HTTP 200 body from 13 December 2026, formatted as JSON. [Request](https://www.wikidata.org/w/api.php?action=wbsearchentities&search=RRR&language=en&type=item&limit=5&format=json) · [CC0 terms](https://www.wikidata.org/wiki/Wikidata:Licensing) | Exact title match can refer to both a film and a soundtrack. The film is not the first hit. |
| [Wikidata labels](wikidata/rrr-labels.json) | Actual HTTP 200 body from 13 December 2026, formatted as JSON. [Request](https://www.wikidata.org/w/api.php?action=wbgetentities&ids=Q60424165%7CQ108080288&props=labels&languages=en&format=json) · [CC0 terms](https://www.wikidata.org/wiki/Wikidata:Licensing) | Both IDs have the same label. Labels cannot establish media type. |
| [JioStar announcement facts](press/jiostar-ramayana-facts.json) | Manually transcribed factual fields and a source link. The original press text, artwork and PDF are excluded. | Historical announcement of an India rental, with an edition and a release day. Keep the supported calendar precision. |
| [Release dates](synthetic/tmdb-release-dates.json) and [watch providers](synthetic/tmdb-watch-providers.json) | Hand-authored in the documented TMDB response shapes. All title, provider and date values are fabricated. [Release contract](https://developer.themoviedb.org/reference/movie-release-dates) · [Provider contract](https://developer.themoviedb.org/reference/movie-watch-providers) | Read the IN region only. Type 4 is unspecified digital. Midnight serialization alone cannot verify an exact time. IN rental and US flatrate remain independent. |
| [RSS feed](synthetic/source-feed.xml) | Hand-authored standard RSS. Publisher, story and dates are fabricated. | Two entries trace to one wire origin. Publication dates are separate from release dates. |
| [Claim cases](synthetic/claim-cases.json) | Hand-authored illustrative inputs and expected behavior for the future resolver and ingestion tests. | Missing region/year, invalid extraction, conflicting dates, explicit postponement, retry/replay and stale-source behavior. |

Credentialed vendor response bodies, YouTube data and publisher feed/article bodies were excluded pending authorized access and fixture-retention clearance. The synthetic files allow offline development; actual provider payload conformance, coverage and production source reliability still need verification. No test runner or adapter is present in the workspace.
