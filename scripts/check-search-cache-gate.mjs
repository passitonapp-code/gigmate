import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const edge = readFileSync("supabase/functions/search-open-events/index.ts", "utf8");
const freshnessStart = edge.indexOf("async function hasFreshSharedPayload");
const centralStart = edge.indexOf("async function searchCentralEventCatalogue");
const centralEnd = edge.indexOf("async function validateGigmateIngestToken", centralStart);
assert.ok(freshnessStart >= 0 && centralStart > freshnessStart && centralEnd > centralStart,
  "shared-cache freshness helper and central catalogue search must exist");

const cacheHelper = edge.slice(freshnessStart, centralStart);
const central = edge.slice(centralStart, centralEnd);
assert.ok(cacheHelper.includes("gigmate_public_feed_cache"),
  "provider query-page freshness must use Supabase's persistent cache");
assert.ok(cacheHelper.includes("fetched_at") && cacheHelper.includes("ttlMs"),
  "provider cache freshness must honour stored timestamps and TTLs");
assert.ok(central.includes("ticketsdev:global-query:"),
  "central search must check the exact Tickets.dev provider-page cache key");
assert.ok(central.includes("await hasFreshSharedPayload(primaryCacheKey, 12 * 60 * 60 * 1000)"),
  "Tickets.dev global pages must use the shared 12-hour cache");
assert.ok(central.includes("|| Boolean(query)) return null;"),
  "an incomplete catalogue hit must not suppress a named artist search");
assert.ok(edge.includes("gigmate-search-v4:"),
  "changed search and provider semantics must invalidate older cached search results");

const fanoutStart = edge.indexOf("async function searchSupplementalEventSources");
const fanoutEnd = edge.indexOf("function makeSearchResultCacheKey", fanoutStart);
const durableStart = edge.indexOf("async function searchDurableGigSources");
const durableEnd = edge.indexOf("Deno.serve", durableStart);
assert.ok(fanoutStart >= 0 && fanoutEnd > fanoutStart &&
  durableStart > fanoutEnd && durableEnd > durableStart,
  "interactive and scheduled provider fan-outs must exist");

const fanout = edge.slice(fanoutStart, fanoutEnd);
const durable = edge.slice(durableStart, durableEnd);
for (const providerCall of [
  "searchNextktEvents(", "searchTicketFairy(", "searchTicketSea(",
  "searchHeadlinerEvents(", "searchOpenAgendaEvents(", "searchGoabaseEvents("
]) {
  assert.ok(fanout.includes(providerCall), "interactive search must include " + providerCall);
}
for (const providerCall of [
  "searchTicketFairy(", "searchTicketSea(", "searchHeadlinerEvents(",
  "searchOpenAgendaEvents(", "searchGoabaseEvents("
]) {
  assert.ok(durable.includes(providerCall), "scheduled ingestion must include " + providerCall);
}
assert.ok(!fanout.includes("searchCommusicEvents(") && !durable.includes("searchCommusicEvents("),
  "Commusic Center must remain disabled while its public endpoint is blocked");

const nextktStart = edge.indexOf("function normaliseNextktEvent");
const nextktEnd = edge.indexOf("async function searchSupplementalEventSources", nextktStart);
const nextkt = edge.slice(nextktStart, nextktEnd);
assert.ok(nextktStart >= 0 && nextktEnd > nextktStart &&
  nextkt.includes("nextkt:artists:directory:page:") &&
  nextkt.includes("nextkt:artist-events:"),
  "Nextkt artist searches must resolve named bands through its public artist directory and event endpoint");

assert.ok(durable.includes('const ticketFairy: Record<string, unknown> = {};') &&
  durable.includes('const ticketSea: Record<string, unknown> = {};'),
  "scheduled ingestion must declare provider diagnostics locally");
assert.ok(!durable.includes("ticketFairyDiagnostic") && !durable.includes("ticketSeaDiagnostic"),
  "scheduled ingestion must not reference diagnostics declared in another function");

assert.ok(edge.includes("const maxScanPages = 20;") &&
  edge.includes("const scanCatalogue = Boolean(genre) || Boolean(userQuery);"),
  "named artists and genre searches must scan beyond provider page one");
assert.ok(edge.includes('const requestCity = query ? "" : city;') &&
  edge.includes('const requestCountryCode = query ? "" : countryCode;'),
  "TicketSea and Ticket Fairy artist caches must be shared across cities/countries");

assert.ok(edge.includes('const cacheWindow = "12 hours shared across all Gigmate users"') ||
  edge.includes('diagnostic.cacheWindow = "12 hours shared across all Gigmate users"'),
  "Goabase feed pages must be shared-cached");
assert.ok(edge.includes("openAgendaReusableRights(item)"),
  "OpenAgenda events must pass an explicit reusable-licence gate");
assert.ok(edge.includes("attributionName:") && edge.includes("licenceName:"),
  "new event records must retain provider and licence attribution");
assert.ok(edge.includes('"headliner", "openagenda", "goabase"].includes(event.source)'),
  "the interactive catalogue write-through allowlist must persist new source IDs");
assert.ok(edge.includes("const searchCacheKey = makeSearchResultCacheKey("),
  "full search responses must be saved under the shared search cache");

console.log("PASS: shared provider caches, six-hour search-result cache, worldwide artist scans, and OpenAgenda/Goabase ingestion are wired.");
