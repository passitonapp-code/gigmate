const today = new Date().toISOString().slice(0, 10);
const end = new Date(Date.now() + 89 * 86400000).toISOString().slice(0, 10);
const supabaseUrl = "https://zwkwvvgjuqqtsvztsthm.supabase.co";
const publishableKey = "sb_publishable_ig9puyn6qRlZHpLdP5nn9Q_MNxp0wed";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error("SMOKE TEST FAILED: " + message);
}

console.log("Tickets.dev public sandbox integration test");
const globalBrowseUrl = new URL("https://api.tickets.dev/v1/events");
globalBrowseUrl.searchParams.set("from", "2027-04-18");
globalBrowseUrl.searchParams.set("to", "2027-04-19");
globalBrowseUrl.searchParams.set("page", "1");
globalBrowseUrl.searchParams.set("pageSize", "20");
const globalBrowseResponse = await fetch(globalBrowseUrl, {
  headers: { "x-api-key": "tk_test_sandbox", "Accept": "application/json" },
  signal: AbortSignal.timeout(30000)
});
const globalBrowseBody = await globalBrowseResponse.text();
let globalBrowsePayload: any;
try { globalBrowsePayload = JSON.parse(globalBrowseBody); }
catch { throw new Error("Tickets.dev global browse did not return JSON: " + globalBrowseBody.slice(0, 500)); }
assert(globalBrowseResponse.ok, "Tickets.dev no-query global browse returned HTTP " + globalBrowseResponse.status + ": " + globalBrowseBody.slice(0, 500));
assert(Array.isArray(globalBrowsePayload.events), "Tickets.dev no-query global browse response does not contain events[]");
console.log("Tickets.dev no-query browse: HTTP " + globalBrowseResponse.status +
  " · fixture events=" + globalBrowsePayload.events.length);

const sandboxUrl = new URL("https://api.tickets.dev/v1/events");
sandboxUrl.searchParams.set("query", "madison square garden");
sandboxUrl.searchParams.set("from", "2026-01-01");
sandboxUrl.searchParams.set("to", "2028-01-01");
sandboxUrl.searchParams.set("page", "1");
sandboxUrl.searchParams.set("pageSize", "20");
const sandboxResponse = await fetch(sandboxUrl, {
  headers: {
    "x-api-key": "tk_test_sandbox",
    "Accept": "application/json",
    "User-Agent": "Gigmate-CI-Sandbox/1.0"
  },
  signal: AbortSignal.timeout(30000)
});
const sandboxBody = await sandboxResponse.text();
let sandboxPayload: any;
try { sandboxPayload = JSON.parse(sandboxBody); }
catch { throw new Error("Tickets.dev sandbox did not return JSON: " + sandboxBody.slice(0, 500)); }
assert(sandboxResponse.ok, "Tickets.dev sandbox returned HTTP " + sandboxResponse.status + ": " + sandboxBody.slice(0, 500));
assert(Array.isArray(sandboxPayload.events), "Tickets.dev sandbox response does not contain events[]");
assert(sandboxPayload.events.length > 0, "Tickets.dev sandbox returned no fixture events for the documented Madison Square Garden query");
const fixture = sandboxPayload.events[0];
assert(fixture.name, "Tickets.dev event has no event name");
assert(typeof fixture.id === "string", "Tickets.dev event has no catalogue ID");
assert(fixture.eventDateLocal || fixture.eventDateUtc || fixture.eventDateLocal === null, "Tickets.dev event date field is missing");
assert(fixture.venue && (fixture.venue.city || fixture.venue.name), "Tickets.dev event has no venue/city data");
assert(Array.isArray(fixture.sources) && fixture.sources.some((source: any) => source.url), "Tickets.dev event is missing marketplace links");
console.log("Tickets.dev sandbox: HTTP " + sandboxResponse.status +
  " · fixture events=" + sandboxPayload.events.length +
  " · first=" + String(fixture.name || fixture.title) +
  " · city=" + String(fixture.venue?.city || ""));

console.log("\nGigmate live Edge Function smoke test");
const edgeResponse = await fetch(supabaseUrl + "/functions/v1/search-open-events", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "apikey": publishableKey,
    "Authorization": "Bearer " + publishableKey
  },
  body: JSON.stringify({
    query: "Metallica",
    location: "Sydney",
    genre: "",
    startDate: today,
    endDate
  }),
  signal: AbortSignal.timeout(45000)
});
const edgeBody = await edgeResponse.text();
let edgePayload: any;
try { edgePayload = JSON.parse(edgeBody); }
catch { throw new Error("Gigmate event function returned non-JSON HTTP " + edgeResponse.status + ": " + edgeBody.slice(0, 500)); }
assert(edgeResponse.ok, "Gigmate event function returned HTTP " + edgeResponse.status);
assert(Array.isArray(edgePayload.events), "Gigmate response is missing events[]");
if ((edgePayload.setupRequired || []).includes("TICKETS_DEV_API_KEY")) {
  console.log("Gigmate live endpoint: HTTP " + edgeResponse.status + " · waiting for the free TICKETS_DEV_API_KEY secret.");
} else {
  assert(Array.isArray(edgePayload.providerDiagnostics), "Gigmate response is missing providerDiagnostics[]");
  assert(edgePayload.providerDiagnostics.length === 1, "Gigmate should use exactly one event provider");
  assert(edgePayload.providerDiagnostics[0].name === "Tickets.dev global event catalogue",
    "Gigmate is not using the global Tickets.dev catalogue");
  console.log("Gigmate live endpoint: HTTP " + edgeResponse.status +
    " · events=" + edgePayload.events.length +
    " · global catalogue=" + edgePayload.providerDiagnostics[0].name);
}

console.log("\nFrontend and source regression checks");
const app = await Deno.readTextFile("app.js");
const html = await Deno.readTextFile("index.html");
const css = await Deno.readTextFile("styles.css");
const edgeCode = await Deno.readTextFile("supabase/functions/search-open-events/index.ts");
const specialsCode = await Deno.readTextFile("supabase/functions/search-nearby-specials/index.ts");
const worker = await Deno.readTextFile("service-worker.js");

assert(!app.includes("searchCommusicBrowser"), "Old Commusic browser search remains in app.js");
assert(!app.includes("Live Music Locator"), "Melbourne/Victoria-only source remains in app.js");
assert(!edgeCode.includes("api.lml.live"), "Melbourne/Victoria API remains in the Edge Function");
assert(!edgeCode.includes("commusicenter.com"), "Commusic provider remains in the Edge Function");
assert(!edgeCode.includes("headliner.guide"), "Regional Headliner feeds remain in the Edge Function");
assert(!edgeCode.includes("oneticket.com.au"), "One Ticket secondary provider remains in the Edge Function");
assert(edgeCode.includes("api.tickets.dev/v1/events"), "Global Tickets.dev catalogue integration is missing");
assert(edgeCode.includes("TICKETS_DEV_API_KEY"), "Tickets.dev secret is not read by the function");
assert(edgeCode.includes("gigmate_public_feed_cache") && edgeCode.includes("12 * 60 * 60 * 1000"),
  "12-hour shared Supabase cache is missing");
assert(!app.includes('functions.invoke("search-nearby-specials"'),
  "Frontend still calls the retired Overpass function");
assert(app.includes("google.com/maps/search/?api=1&query="),
  "Location-based specials map search link is missing");
assert(app.includes("specials-search-form") && app.includes("searchVenueSpecialsFromInput"),
  "Specials search form is not wired");
assert(html.includes('id="specials-search-form"') && html.includes('id="specials-location"'),
  "Specials search form/input is missing");
assert(css.includes(".specials-hero") && css.includes(".specials-search-card"),
  "Redesigned specials styles are missing");
assert(worker.includes("gigmate-shell-v13"), "Service worker cache was not refreshed");
console.log("Frontend checks passed: one global provider, no Melbourne/local-only gig feeds, no Overpass request, specials search wired.");
console.log("Smoke tests completed. Sandbox fixtures validate parsing; live catalogue results require TICKETS_DEV_API_KEY.");
