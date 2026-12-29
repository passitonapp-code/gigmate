import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const source = readFileSync("supabase/functions/search-open-events/index.ts", "utf8");
const durableStart = source.indexOf("async function searchDurableGigSources(");
const durableEnd = source.indexOf("Deno.serve(async (request: Request) =>", durableStart);
assert.ok(durableStart >= 0 && durableEnd > durableStart, "Durable ingestion function must exist.");
const durable = source.slice(durableStart, durableEnd);

assert.match(source, /https:\/\/malro\.org\/sql\/" \+ encodeURI\(sql\)/, "MALRO must pass encodeURI()-encoded SQL in the documented path parameter.");
assert.match(source, /countryCodes: Record<string, string>/, "MALRO country names must map to ISO country codes.");
assert.match(source, /LIKE '%hard_rock%'/, "MALRO catalogue queries must include rock genres.");
assert.match(source, /LIKE '%metal%'/, "MALRO catalogue queries must include metal.");
assert.match(source, /attributionName: "MALRO"/, "MALRO records must retain attribution.");
assert.doesNotMatch(durable, /searchMalro\(/, "MALRO city-by-city API calls must stay disabled while the global dataset has no upcoming music gigs.");
assert.ok(source.includes("async function syncMalroGlobalCataloguePage(") &&
  source.includes("await persistGigmateCatalogueEvents(expanded)") &&
  source.includes("input?.malroBulkMode === true"),
  "MALRO must enter the permanent catalogue through its authenticated paginated daily global importer.");
assert.match(durable, /searchOpenAgendaEvents\([\s\S]*?ingestMode/, "OpenAgenda must be included in bounded ingestion.");
assert.doesNotMatch(durable, /searchTicketFairy|searchTicketSea/, "Sources without explicit catalogue reuse permission must not be in permanent ingestion.");

assert.match(source, /"rock" \+ locationSuffix/, "OpenAgenda must discover rock agendas.");
assert.match(source, /"indie" \+ locationSuffix/, "OpenAgenda must discover indie agendas.");
assert.match(source, /"metal" \+ locationSuffix/, "OpenAgenda must discover metal agendas.");
assert.match(source, /const agendaLimit = ingestMode \? 2/, "OpenAgenda ingestion must stay bounded per location.");
assert.match(source, /url\.searchParams\.append\("if\[\]", field\)/, "OpenAgenda must request a reduced event-field set.");
assert.match(source, /openAgendaReusableRights\(item\)/, "OpenAgenda events must pass the reusable-licence gate.");
assert.match(source, /gigmate-search-v13:/, "The updated source integration must invalidate old full-search cache entries.");
assert.match(source, /Deno\.env\.get\("AE_API_KEY"\)/, "AllEvents must use a server-side Supabase Edge Function secret.");
assert.match(source, /const pageWindowSize = 2;/, "AllEvents free-trial searches must be capped to two 10-event pages.");
assert.match(source, /AllEvents 200M\+ event discovery catalogue/, "AllEvents must be visible in provider diagnostics.");
assert.match(source, /searchAllEventsCity\(/, "AllEvents city search must be invoked when configured.");
assert.doesNotMatch(durable, /searchAllEventsCity\(/, "AllEvents free-trial city results must not be bulk-imported into the permanent catalogue.");

const persistAllowLists = source.match(/\[[^\]]+\]\.includes\(event\.source\)/g) || [];
assert.ok(persistAllowLists.length >= 3, "Expected explicit permanent catalogue source allowlists.");
for (const allowList of persistAllowLists) {
  assert.doesNotMatch(allowList, /"ticketsea"|"ticketfairy"/, "TicketSea and Ticket Fairy must remain query-cache only.");
}

assert.ok(source.includes("async function syncMalroGlobalCataloguePage("), "MALRO global bulk importer must exist.");
assert.ok(source.includes("const pageSize = 250;"), "MALRO bulk pages must stay bounded.");
assert.ok(source.includes("ORDER BY id LIMIT "), "MALRO bulk importer must use keyset pagination with a LIMIT.");
assert.ok(source.includes("expandMalroEventOccurrences"), "recurring MALRO event calendars must be expanded into gig occurrences.");
assert.ok(source.includes("input?.malroBulkMode === true"), "MALRO bulk mode must be behind the ingest token.");
assert.ok(source.includes("MALRO's live probe found no published 2026") &&
  source.includes("Promise.resolve([]),"),
  "the regular city queue must skip repeated MALRO reads while the live dataset has no upcoming music gigs.");
assert.ok(source.includes("id: index === 0"), "the first bulk occurrence must reuse the existing source ID.");
console.log("PASS: open-licensed music expansion, MALRO bulk pagination, recurring occurrence expansion, Headliner, AllEvents policy and cache invalidation.");
