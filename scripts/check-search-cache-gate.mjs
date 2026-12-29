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
assert.ok(central.includes("if (events.length === 0) return null;"),
  "saved catalogue matches must be served even when upstream provider cache is cold or rate-limited");
assert.ok(central.includes("durable search database"),
  "the shared catalogue must be the durable search source, not gated by upstream cache freshness");
assert.ok(!central.includes("primarySearchAlreadyCached"),
  "a cold upstream cache must not suppress already indexed gigs");
assert.ok(edge.includes("const ttlMs = eventCount === 0"),
  "empty/partial result caches must use shorter TTLs than successful results");
assert.ok(edge.includes("countUnfilteredCatalogueMatches"),
  "genre-only zero results must report broader catalogue matches");
assert.ok(edge.includes("gigmate-search-v11:"),
  "changed provider semantics must invalidate older search-result cache entries");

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
  "searchHeadlinerEvents(", "searchOpenAgendaEvents(", "searchGoabaseEvents(",
  "searchKdjEvents(", "searchJazzLiveEvents("
]) {
  assert.ok(fanout.includes(providerCall), "interactive search must include " + providerCall);
}
for (const providerCall of [
  "searchMalro(", "searchHeadlinerEvents(", "searchOpenAgendaEvents(",
  "searchGoabaseEvents(", "searchKdjEvents("
]) {
  assert.ok(durable.includes(providerCall), "scheduled ingestion must include " + providerCall);
}
assert.ok(!fanout.includes("searchCommusicEvents(") && !durable.includes("searchCommusicEvents("),
  "Commusic Center must remain disabled while its public endpoint is blocked");

assert.ok(durable.includes('const malro: Record<string, unknown> = {};') &&
  durable.includes('const openagenda: Record<string, unknown> = {};'),
  "scheduled ingestion must declare open-licensed music provider diagnostics locally");
assert.ok(!durable.includes("searchTicketFairy(") && !durable.includes("searchTicketSea("),
  "Ticket Fairy and TicketSea must not be bulk-ingested into Gigmate's permanent database");
assert.ok(!durable.includes("ticketFairyDiagnostic") && !durable.includes("ticketSeaDiagnostic"),
  "scheduled ingestion must not reference diagnostics declared in another function");

assert.ok(edge.includes("const maxScanPages = 20;") &&
  edge.includes("const scanCatalogue = Boolean(genre) || Boolean(userQuery);"),
  "named artists and genre searches must scan beyond provider page one");
assert.ok(edge.includes('const requestCity = query ? "" : city;') &&
  edge.includes('const requestCountryCode = query ? "" : countryCode;'),
  "TicketSea and Ticket Fairy artist caches must be shared across cities/countries");

assert.ok(edge.includes('diagnostic.cacheWindow = "12 hours shared across all Gigmate users"') &&
  edge.includes("goabase:v1:parties:"),
  "Goabase feed pages must be shared-cached");
assert.ok(edge.includes("openAgendaReusableRights(item)"),
  "OpenAgenda events must pass an explicit reusable-licence gate");
assert.ok(edge.includes("async function searchKdjEvents(") &&
  edge.includes("https://www.k-dj.jp/api/events.php") &&
  edge.includes("kdj:v1:global-events") &&
  edge.includes('attributionName: "K-DJ.jp"') &&
  edge.includes('diagnostic.rateLimit = "60 requests per minute per IP; Gigmate makes one shared cached feed request per 12 hours"'),
  "K-DJ must use the documented no-key API, shared cache and visible attribution");
assert.ok(edge.includes('provider_page_url: event.sourceUrl || null'),
  "the original provider event page must be stored alongside direct ticket links");
assert.ok(edge.includes('"headliner", "openagenda", "goabase", "kdj"].includes(event.source)'),
  "interactive catalogue write-through must persist every new provider");
assert.ok(edge.includes('kdj: "kdj-"') &&
  edge.includes("const searchCacheKey = makeSearchResultCacheKey("),
  "stable K-DJ provider IDs and shared search-cache writes must exist");

assert.ok(fanout.includes("searchJazzLiveEvents("),
  "interactive searches must include the four Jazz Live regional feeds");
assert.ok(!durable.includes("searchJazzLiveEvents("),
  "Jazz Live must remain query-time-only rather than being bulk-ingested");
assert.ok(edge.includes("jazzlive:v1:events:") &&
  edge.includes('payload?.license?.id !== "CC-BY-4.0"'),
  "Jazz Live must use a shared regional cache and verify the CC BY 4.0 licence");
assert.ok(edge.includes('source: "jazzlive"') &&
  edge.includes('licenceName: "CC BY 4.0"') &&
  edge.includes("Jazz Live regional calendar credit is retained on every event"),
  "Jazz Live results must retain the event page, provider attribution and licence");
assert.ok(edge.includes("Photos, ticket URLs, prices and third-party descriptions are not copied."),
  "Jazz Live integration must exclude non-licensed asset/ticket fields");
assert.ok(!edge.includes('"kdj", "jazzlive"].includes(event.source)'),
  "Jazz Live must not be written into the permanent proprietary event catalogue");

console.log("PASS: shared provider caches, worldwide artist scans, OpenAgenda/Goabase/K-DJ and licence-safe Jazz Live read-through are wired.");
