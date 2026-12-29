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


const musickStart = source.indexOf("async function syncMusickAustraliaCatalogue(");
const musickEnd = source.indexOf("async function searchDurableGigSources(", musickStart);
assert.ok(musickStart >= 0 && musickEnd > musickStart,
  "Musick Australia-wide snapshot importer must exist before the city-based ingestion worker.");
const musick = source.slice(musickStart, musickEnd);
assert.match(musick, /MUSICK_RAPIDAPI_KEY/, "Musick API key must be read only from server-side Edge Function secrets.");
assert.match(musick, /MUSICK_RAPIDAPI_HOST/, "Musick RapidAPI host must be configurable from a server-side secret.");
assert.match(musick, /"tsn\.p\.rapidapi\.com"/, "Musick must default to the host derived from its TSN RapidAPI API slug.");
assert.match(musick, /\/v1\/gigs/, "Musick must use its documented gigs endpoint.");
assert.match(musick, /searchParams\.set\("from"/, "Musick snapshot must set its start date.");
assert.match(musick, /searchParams\.set\("to"/, "Musick snapshot must set its end date.");
assert.match(musick, /requestedLimit = 100/, "Musick must respect the provider's 100-record request limit.");
assert.ok(musick.includes('url.searchParams.set("offset"') && musick.includes("totalPages") && musick.includes("nextPage"),
  "Musick national imports must checkpoint and paginate the complete snapshot.");
assert.match(musick, /X-RapidAPI-Key/, "Musick RapidAPI credentials must be sent server-side.");
assert.match(source, /source: "musick"/, "Musick records must be normalised into the shared catalogue source.");
assert.match(source, /musick: "musick-"/, "Musick event IDs must have a dedicated provider prefix.");
assert.match(source, /input\?\.musickBulkMode === true/, "Musick bulk sync must be restricted to the authenticated ingestion branch.");
assert.match(source, /await syncMusickAustraliaCatalogue\(/, "Musick ingestion must be invoked by its authenticated bulk branch.");
assert.match(musick, /snapshotComplete/, "Incomplete Musick results must be checkpointed rather than treated as full coverage.");
assert.match(musick, /snapshotComplete && saved >= events\.length/, "Missing source records may only be deactivated after a complete successful snapshot.");
assert.doesNotMatch(durable, /syncMusickAustraliaCatalogue|MUSICK_RAPIDAPI/,
  "Musick provider requests must never run from per-user city searches.");

assert.match(source, /"rock" \+ locationSuffix/, "OpenAgenda must discover rock agendas.");
assert.match(source, /"indie" \+ locationSuffix/, "OpenAgenda must discover indie agendas.");
assert.match(source, /"metal" \+ locationSuffix/, "OpenAgenda must discover metal agendas.");
assert.match(source, /const agendaLimit = ingestMode \? 2/, "OpenAgenda ingestion must stay bounded per location.");
assert.match(source, /url\.searchParams\.append\("if\[\]", field\)/, "OpenAgenda must request a reduced event-field set.");
assert.match(source, /openAgendaReusableRights\(item\)/, "OpenAgenda events must pass the reusable-licence gate.");
assert.match(source, /gigmate-search-v14:/, "The updated source integration must invalidate old full-search cache entries.");




assert.doesNotMatch(durable, /searchAllEventsCity\(/, "AllEvents free-trial city results must not be bulk-imported into the permanent catalogue.");
assert.equal((source.match(/searchAllEventsCity\(/g) || []).length, 1, "AllEvents free-trial calls must stay dormant until a deliberate quota budget is configured.");

const persistAllowLists = source.match(/\[[^\]]+\]\.includes\(event\.source\)/g) || [];
assert.ok(persistAllowLists.length >= 1, "Expected the explicit shared-catalogue provider allowlist.");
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
console.log("PASS: Musick Australia-wide snapshot, open-licensed music expansion, MALRO bulk pagination, recurring occurrence expansion, Headliner, AllEvents policy and cache invalidation.");
