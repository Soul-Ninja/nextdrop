import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { countryCodes } from "../src/lib/domain/countries";
import { release, region, timing } from "../src/lib/domain/release";
import { sourcePage, type SourceAdapter } from "../src/lib/sources/adapter";
import dates from "./fixtures/synthetic/tmdb-release-dates.json";
import press from "./fixtures/press/jiostar-ramayana-facts.json";
import cases from "./fixtures/synthetic/claim-cases.json";

const id = "00000000-0000-4000-8000-000000000001";

test("assigned regions match the SQL domain", () => {
  assert.equal(new Set(countryCodes).size, 249);
  assert.ok(readFileSync("migrations/001_foundation.up.sql", "utf8").includes(countryCodes.join(" ")));
  assert.equal(region.parse(press.region), "IN");
  for (const code of ["in", "ZZ", "XK", null, ""]) assert.equal(region.safeParse(code).success, false);
});

test("day precision excludes timestamps even for serialized midnight", () => {
  const digital = dates.results[0].release_dates[1];
  const value = { precision: "day", date_start: digital.release_date.slice(0, 10) };
  timing.parse(value);
  assert.equal(timing.safeParse({ ...value, exact_at: digital.release_date }).success, false);
});

test("calendar dates, month anchors, ranges and zones", () => {
  const invalid = cases.cases.find(row => row.id === "invalid_calendar_date")!;
  for (const value of [
    { precision: "day", date_start: invalid.input.dateStart },
    { precision: "month", date_start: "2024-02-02" },
    { precision: "range", date_start: "2024-03-01", date_end: "2024-02-29" },
    { precision: "timestamp", exact_at: "2024-02-29T12:00:00" },
    { precision: "unknown", date_start: "2024-02-29" },
  ]) assert.equal(timing.safeParse(value).success, false);
  timing.parse({ precision: "timestamp", exact_at: "2024-02-29T12:00:00+05:30" });
  timing.parse({ precision: "month", date_start: "2024-02-01" });
});

test("rental and generic digital cannot be streaming_now", () => {
  const event = {
    title_id: id, region: press.region, release_type: press.releaseType,
    provider_id: id, edition_key: press.edition, status: "confirmed",
    timing: { precision: press.precision, date_start: press.dateStart },
  };
  release.parse(event);
  for (const release_type of ["theatrical", "digital_unspecified", "digital_purchase", press.releaseType]) {
    assert.equal(release.safeParse({ ...event, release_type, status: "streaming_now" }).success, false);
  }
  release.parse({ ...event, release_type: "subscription", status: "streaming_now" });
  assert.equal(release.safeParse({ ...event, region: null }).success, false);
});

test("adapter replay preserves provenance and validates cursors and URLs", async () => {
  const item = {
    source_id: id, external_id: "fixture", canonical_url: "https://example.invalid/item",
    content_hash: "fixture-hash", origin_key: "fixture-wire",
    published_at: null, updated_at: null, permitted_excerpt: null,
    fetched_at: "2099-03-01T00:00:00Z",
  };
  const adapter: SourceAdapter = {
    async fetch(cursor) {
      return sourcePage.parse(cursor === null
        ? { items: [item], nextCursor: "second" }
        : { items: [], nextCursor: null });
    },
  };
  const first = await adapter.fetch(null);
  assert.deepEqual(await adapter.fetch(null), first);
  assert.deepEqual(await adapter.fetch(first.nextCursor), { items: [], nextCursor: null });
  assert.equal(sourcePage.safeParse({ ...first, nextCursor: 1 }).success, false);
  assert.equal(sourcePage.safeParse({
    ...first, items: [{ ...item, canonical_url: "javascript:void(0)" }],
  }).success, false);
});
