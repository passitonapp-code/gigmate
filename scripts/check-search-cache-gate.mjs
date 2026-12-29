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
assert.ok(central.includes("An empty catalogue result is still a successful search."),
  "saved catalogue matches must be served even when upstream provider cache is cold or rate-limited");
assert.ok(central.includes("shared database only; provider ingestion is scheduled centrally"),
  "the shared catalogue must be the durable search source, not gated by upstream cache freshness");
assert.ok(!central.includes("primarySearchAlreadyCached"),
  "a cold upstream cache must not suppress already indexed gigs");
assert.ok(edge.includes("const ttlMs = eventCount === 0"),
  "empty/partial result caches must use shorter TTLs than successful results");
assert.ok(edge.includes("countUnfilteredCatalogueMatches"),
  "genre-only zero results must report broader catalogue matches");
assert.ok(edge.includes("gigmate-search-v13:"),
  "changed provider semantics must invalidate older search-result cache entries");

const handlerStart = edge.indexOf("Deno.serve(async (request: Request) =>");
assert.ok(handlerStart >= 0, "request handler must exist");
const handler = edge.slice(handlerStart);
const durableStart = edge.indexOf("async function searchDurableGigSources(");
const durableEnd = edge.indexOf("Deno.serve", durableStart);
assert.ok(durableStart >= 0 && durableEnd > durableStart,
  "scheduled provider ingestion must exist");
const durable = edge.slice(durableStart, durableEnd);

assert.ok(handler.includes("if (ingestMode)") &&
  handler.includes("searchDurableGigSources("),
  "only authenticated ingest requests should invoke the durable provider fan-out");
assert.ok(handler.includes("searchCentralEventCatalogue("),
  "normal user searches must use the central catalogue");
for (const providerCall of [
  "searchSupplementalEventSources(", "searchAllEventsCity(",
  "searchGlobalCatalogue(", "searchTicketSea(", "searchTicketFairy("
]) {
  assert.ok(!handler.includes(providerCall),
    "normal visitor requests must not call provider API " + providerCall);
}
for (const providerCall of [
  "searchHeadlinerEvents(", "searchOpenAgendaEvents(",
  "searchGoabaseEvents(", "searchKdjEvents("
]) {
  assert.ok(durable.includes(providerCall),
    "scheduled ingestion must include " + providerCall);
}
assert.ok(!durable.includes("searchTicketFairy(") && !durable.includes("searchTicketSea("),
  "Ticket Fairy and TicketSea must not be bulk-ingested into Gigmate's permanent database");
assert.ok(durable.includes('const malro: Record<string, unknown> = {};') &&
  durable.includes('const openagenda: Record<string, unknown> = {};'),
  "scheduled ingestion must declare per-source diagnostics");
assert.ok(!durable.includes("searchMalro("),
  "MALRO city queries must stay disabled while its daily global dataset contains no upcoming gigs.");
assert.ok(edge.includes("async function syncMalroGlobalCataloguePage("),
  "MALRO's single daily global refresh must remain available for future source data.");
assert.ok(!durable.includes("searchJazzLiveEvents("),
  "Jazz Live must remain query-time-only until bulk-import rights are confirmed");
assert.ok(edge.includes("clean(event.description, 280)") &&
  edge.includes('event.image && /^https?:\\/\\//i.test(event.image)'),
  "catalogue writes must keep descriptions compact and store external image URLs only");
assert.ok(edge.includes('url.searchParams.set("limit", "200")') &&
  edge.includes("page <= 10") &&
  edge.includes('"headliner-v2"'),
  "Headliner ingestion must fetch up to 2,000 upcoming shows per metro using a fresh cache namespace");
assert.ok(edge.includes("async function retireMissingHeadlinerEvents(") &&
  edge.includes("await retireMissingHeadlinerEvents(location, headlinerDiagnostic)"),
  "complete Headliner refreshes must retire listings removed from the upstream feed");
assert.ok(handler.includes("searchCentralEventCatalogue(") &&
  handler.includes("writeSearchResultCache("),
  "the visitor flow must serve and cache central-database results");
assert.ok(edge.includes("const ttlMs = eventCount === 0"),
  "empty search results must expire more quickly than positive results");
assert.ok(edge.includes("gigmate-search-v13:"),
  "the new search architecture must invalidate old shared search responses");
assert.ok(edge.includes("async function syncMalroGlobalCataloguePage(") &&
  edge.includes("input?.malroBulkMode === true"),
  "MALRO bulk catalogue imports must use an authenticated scheduled path");
assert.ok(edge.includes("const pageSize = 250;") &&
  edge.includes("ORDER BY id LIMIT ") && edge.includes("nextCursor"),
  "MALRO bulk import must paginate respectfully with a stable keyset cursor");
assert.ok(edge.includes("expandMalroEventOccurrences") &&
  edge.includes(".slice(0, 52)"),
  "MALRO recurring events must expand to separately searchable dated gigs");
assert.ok(edge.includes("one paginated MALRO request per scheduled minute"),
  "MALRO bulk sync must throttle requests to one per minute");

console.log("PASS: visitor searches are central-database-only; scheduled ingestion, compact storage, Headliner refresh, and cache controls are enforced.");

