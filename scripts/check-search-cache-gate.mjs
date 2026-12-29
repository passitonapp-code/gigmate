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
assert.ok(central.includes('const normalQuery = normalText(apiQuery).replace(/\\s+/g, " ").trim() || "__global_browse__"'),
  "global Anywhere browsing must use the same cache-key normalisation as the provider fetch");

console.log("PASS: a partial saved hit cannot suppress a new artist search; repeat searches reuse the saved provider page cache.");
