import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const source = readFileSync("supabase/functions/search-open-events/index.ts", "utf8");
const handlerStart = source.indexOf("Deno.serve(async (request: Request) =>");
assert.ok(handlerStart >= 0, "Search request handler must exist.");
const handler = source.slice(handlerStart);

assert.ok(handler.includes("searchCentralEventCatalogue("),
  "An Anywhere browse must search the shared Gigmate database.");
assert.ok(handler.includes("writeSearchResultCache("),
  "Global searches must be cached across visitors.");
assert.ok(!handler.includes("searchGlobalCatalogue("),
  "Visitor searches must not call Tickets.dev directly.");
assert.ok(!handler.includes("searchAllEventsCity("),
  "Visitor searches must not call AllEvents directly.");
assert.ok(source.includes('const normalQuery = normalText(query).replace(/\\s+/g, " ").trim() || "__global_browse__";'),
  "The dormant Tickets.dev helper must retain a safe no-keyword global-browse mode.");
assert.ok(source.includes('if (query) url.searchParams.set("query", query);'),
  "The dormant provider helper must omit a restrictive query parameter for global browse.");

console.log("PASS: Anywhere searches use the shared catalogue and cache; visitor searches do not create provider requests.");
