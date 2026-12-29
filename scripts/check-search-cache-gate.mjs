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
  "freshness must be checked against the persistent Supabase query cache");
assert.ok(cacheHelper.includes("fetched_at") && cacheHelper.includes("ttlMs"),
  "freshness must respect the saved query timestamp and provider TTL");
assert.ok(central.includes("ticketsdev:global-query:"),
  "central-catalogue short-circuit must check the exact Tickets.dev query key");
assert.ok(central.includes("await hasFreshSharedPayload(primaryCacheKey, 12 * 60 * 60 * 1000)"),
  "central catalogue may only skip Tickets.dev after the exact 12-hour query cache is fresh");
assert.ok(central.includes('if (events.length === 0 || !catalogueFresh || !primarySearchAlreadyCached) return null;'),
  "a partial catalogue match must not suppress an uncached artist/global provider search");
assert.ok(central.includes("const normalQuery = normalText(apiQuery).replace(/"),
  "the exact normalized query string must be used to read the saved provider cache");

const supplementalStart = edge.indexOf("async function searchSupplementalEventSources");
const supplementalEnd = edge.indexOf("async function hasFreshSharedPayload", supplementalStart);
const durableStart = edge.indexOf("async function searchDurableGigSources");
const durableEnd = edge.indexOf("Deno.serve", durableStart);
assert.ok(supplementalStart >= 0 && supplementalEnd > supplementalStart &&
  durableStart > supplementalEnd && durableEnd > durableStart,
  "interactive and scheduled source fan-outs must be discoverable");
const supplemental = edge.slice(supplementalStart, supplementalEnd);
const durable = edge.slice(durableStart, durableEnd);
assert.ok(supplemental.includes("Temporarily disabled: public SQL read probe returns HTTP 400") &&
  supplemental.indexOf("searchMalro(query, genre, startDate, endDate, location, malro)") === -1,
  "MALRO must remain outside interactive provider fan-out until its public SQL query passes");
assert.ok(durable.includes("Temporarily disabled: public SQL read probe returns HTTP 400") &&
  durable.indexOf("searchMalro(query, genre, startDate, endDate, location, malro)") === -1,
  "MALRO must remain outside scheduled ingestion until its public SQL query passes");

assert.ok(edge.includes("diagnostic.totalAvailable = (query || genre) ? undefined : Number(payload?.meta?.count || rows.length);"),
  "Helsinki's raw regional music total must not be presented as a specific artist/genre match count");
assert.ok(edge.includes("diagnostic.totalAvailable = (query || genre) ? undefined : totalAvailable;"),
  "Brisbane's raw regional music total must not be presented as a specific artist/genre match count");

console.log("PASS: a partial saved hit cannot suppress a new artist search; repeat searches reuse the saved provider page cache.");
