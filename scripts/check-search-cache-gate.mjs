import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const edge = readFileSync("supabase/functions/search-open-events/index.ts", "utf8");
const start = edge.indexOf("async function hasFreshSharedPayload");
const centralStart = edge.indexOf("async function searchCentralEventCatalogue");
const centralEnd = edge.indexOf("async function validateGigmateIngestToken", centralStart);
assert.ok(start >= 0 && centralStart > start && centralEnd > centralStart,
  "shared-cache freshness helper and central search function must exist");

const cacheHelper = edge.slice(start, centralStart);
const central = edge.slice(centralStart, centralEnd);
assert.ok(cacheHelper.includes("gigmate_public_feed_cache"),
  "provider query-page freshness must be checked against Supabase's persistent cache");
assert.ok(cacheHelper.includes("fetched_at") && cacheHelper.includes("ttlMs"),
  "provider cache freshness must respect the saved timestamp and TTL");
assert.ok(central.includes("ticketsdev:global-query:"),
  "the DB shortcut must check the exact Tickets.dev provider-page cache key");
assert.ok(central.includes("await hasFreshSharedPayload(primaryCacheKey, 12 * 60 * 60 * 1000)"),
  "Tickets.dev pages must use the shared 12-hour cache");
assert.ok(central.includes("|| Boolean(query)) return null;"),
  "a database hit must not hide unscanned pages for a named artist query");
assert.ok(edge.includes("gigmate-search-v2:"),
  "changed search semantics must not reuse the old partial search-result cache");

const fanoutStart = edge.indexOf("async function searchSupplementalEventSources");
const fanoutEnd = edge.indexOf("function makeSearchResultCacheKey", fanoutStart);
const durableStart = edge.indexOf("async function searchDurableGigSources");
const durableEnd = edge.indexOf("Deno.serve", durableStart);
assert.ok(fanoutStart >= 0 && fanoutEnd > fanoutStart &&
  durableStart > fanoutEnd && durableEnd > durableStart,
  "interactive and scheduled source fan-outs must be present");
const fanout = edge.slice(fanoutStart, fanoutEnd);
const durable = edge.slice(durableStart, durableEnd);

assert.ok(fanout.includes("searchCommusicEvents(") && fanout.includes("searchNextktEvents("),
  "live searches must include Commusic Center and Nextkt");
const nextktStart = edge.indexOf("function normaliseNextktEvent");
const nextktEnd = edge.indexOf("async function searchSupplementalEventSources", nextktStart);
const nextkt = edge.slice(nextktStart, nextktEnd);
assert.ok(nextktStart >= 0 && nextktEnd > nextktStart &&
  nextkt.includes("nextkt:artists:directory:page:") &&
  nextkt.includes("nextkt:artist-events:"),
  "Nextkt artist searches must resolve bands through the public artist directory and its event endpoint");
assert.ok(durable.includes("searchCommusicEvents(") &&
  durable.includes('const ticketFairy: Record<string, unknown> = {};') &&
  durable.includes('const ticketSea: Record<string, unknown> = {};'),
  "scheduled ingestion must include Commusic and use local provider diagnostics");
assert.ok(!durable.includes("ticketFairyDiagnostic") && !durable.includes("ticketSeaDiagnostic"),
  "scheduled ingestion must not reference diagnostics declared only in another function");
assert.ok(edge.includes("const maxScanPages = 20;") &&
  edge.includes("const scanCatalogue = Boolean(genre) || Boolean(userQuery);"),
  "all named artist searches, including Anywhere, must scan beyond provider page one");
assert.ok(edge.includes('const requestCity = query ? "" : city;') &&
  edge.includes('const requestCountryCode = query ? "" : countryCode;'),
  "TicketSea and Ticket Fairy artist lookups must share global query caches across cities");

console.log("PASS: shared query cache, multi-page artist search, global provider caches and durable ingestion are wired.");
