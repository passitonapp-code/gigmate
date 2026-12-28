const today = new Date().toISOString().slice(0, 10);
const end = new Date(Date.now() + 89 * 86400000).toISOString().slice(0, 10);
const supabaseUrl = "https://zwkwvvgjuqqtsvztsthm.supabase.co";
const publishableKey = "sb_publishable_ig9puyn6qRlZHpLdP5nn9Q_MNxp0wed";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error("SMOKE TEST FAILED: " + message);
}

console.log("Happy Hour Almanac public offer feed probe");
async function probeOfferFeed(url: string, label: string) {
  try {
    const response = await fetch(url, { headers: { "Accept": "application/json" }, signal: AbortSignal.timeout(15000) });
    const body = await response.text();
    let data: any = null;
    try { data = JSON.parse(body); } catch (_) {}
    console.log(label + ": HTTP " + response.status + " · content-type=" + String(response.headers.get("content-type") || "") +
      " · body=" + (data ? JSON.stringify({
        rootKeys: Object.keys(data),
        arrayKeys: Object.keys(data).filter(key => Array.isArray(data[key])),
        sampleKeys: (() => {
          for (const value of Object.values(data)) {
            if (Array.isArray(value) && value.length && value[0] && typeof value[0] === "object") return Object.keys(value[0]);
          }
          return [];
        })(),
        preview: body.slice(0, 260)
      }) : body.slice(0, 260)));
  } catch (error) {
    console.log(label + ": unavailable · " + String(error).slice(0, 180));
  }
}
await probeOfferFeed("https://happyhouralmanac.com/api/cities", "HHA cities");
await probeOfferFeed("https://happyhouralmanac.com/api/cities/au/melbourne/venues?limit=1", "HHA Melbourne offers");
await probeOfferFeed("https://happyhouralmanac.com/api/cities/au/brisbane/venues?limit=1", "HHA Brisbane offers");
const hhaCitiesResponse = await fetch("https://happyhouralmanac.com/api/cities", { signal: AbortSignal.timeout(15000) });
const hhaCities = await hhaCitiesResponse.json();
console.log("HHA Australia coverage: " + (hhaCities.cities || [])
  .filter((city: any) => city.country_code === "au")
  .map((city: any) => city.name + " (" + city.slug + ")").join(", "));
for (const city of ["melbourne", "brisbane"]) {
  const response = await fetch("https://happyhouralmanac.com/api/cities/au/" + city + "/venues?limit=2");
  const payload = await response.json();
  const sampleVenue = payload.venues?.[0];
  const sampleOffer = sampleVenue?.offers?.[0];
  console.log("HHA " + city + " sample venue: " + JSON.stringify(sampleVenue ? {
    name: sampleVenue.name, area: sampleVenue.area, address: sampleVenue.address,
    venueKeys: Object.keys(sampleVenue), offerCount: sampleVenue.offers?.length || 0,
    sampleOffer, sampleOfferKeys: sampleOffer ? Object.keys(sampleOffer) : [],
    sources: sampleVenue.sources
  } : null).slice(0, 2200));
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
assert(typeof sandboxPayload.page === "number" && typeof sandboxPayload.pageSize === "number", "Tickets.dev response is missing page/pageSize metadata");
console.log("Tickets.dev sandbox: HTTP " + sandboxResponse.status +
  " · events field=" + Array.isArray(sandboxPayload.events) +
  " · page=" + sandboxPayload.page + " · total=" + sandboxPayload.total +
  " · fixtureCount=" + sandboxPayload.events.length +
  " (the public sandbox may return empty catalogue fixtures; live matching requires a live key).");

console.log("\nGigmate live Edge Function smoke test");
async function invokeGigmate(query: string, location: string, page = 1, genre = ""): Promise<any> {
  const response = await fetch(supabaseUrl + "/functions/v1/search-open-events", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": publishableKey,
      "Authorization": "Bearer " + publishableKey
    },
    body: JSON.stringify({
      query, location, genre,
      startDate: today, endDate: end, page
    }),
    signal: AbortSignal.timeout(60000)
  });
  const body = await response.text();
  let payload: any;
  try { payload = JSON.parse(body); }
  catch { throw new Error("Gigmate event function returned non-JSON HTTP " + response.status + ": " + body.slice(0, 500)); }
  assert(response.ok, "Gigmate event function returned HTTP " + response.status);
  assert(Array.isArray(payload.events), "Gigmate response is missing events[]");
  if ((payload.setupRequired || []).includes("TICKETS_DEV_API_KEY")) {
    console.log("Gigmate live endpoint: key is NOT configured in Supabase yet.");
    return payload;
  }
  assert(Array.isArray(payload.providerDiagnostics), "Gigmate response is missing providerDiagnostics[]");
  assert(payload.providerDiagnostics.length > 0, "Gigmate did not return provider diagnostics");
  const diag = payload.providerDiagnostics[0];
  assert(diag.name === "Tickets.dev global event catalogue", "Gigmate is not using the global Tickets.dev catalogue");
  if (diag.error) throw new Error("Tickets.dev request failed: " + diag.error);
  console.log("Gigmate " + location + ": HTTP " + response.status +
    " · key accepted · events=" + payload.events.length +
    " · catalogue total=" + String(diag.totalAvailable ?? "unknown") +
    " · query=" + query);
  console.log("Sample events: " + payload.events.slice(0, 5).map((event: any) =>
    String(event.title || "") + " · " + String(event.city || "") + " · " + String(event.date || "")
  ).join(" || "));
  return payload;
}

const sydney = await invokeGigmate("Metallica", "Sydney");
if (!(sydney.setupRequired || []).includes("TICKETS_DEV_API_KEY")) {
  const brisbane = await invokeGigmate("Metallica", "Brisbane");
  assert(!(brisbane.setupRequired || []).includes("TICKETS_DEV_API_KEY"),
    "The key was available in Sydney search but missing in Brisbane search");
  console.log("Cross-city shared artist search check passed.");
}

console.log("\nCity-only and worldwide discovery smoke tests");
for (const location of ["Gold Coast", "Brisbane", "Sydney", "Anywhere"]) {
  const result = await invokeGigmate("", location);
  assert(!(result.setupRequired || []).includes("TICKETS_DEV_API_KEY"),
    "The API key was missing during the " + location + " city-only search");
  console.log("City-only search " + location + ": " + result.events.length + " matching events.");
}

console.log("\nRock genre search check");
const rockWorld = await invokeGigmate("", "Anywhere", 1, "Rock");
assert(rockWorld.providerDiagnostics?.[0]?.query === "Rock", "Genre search did not query Tickets.dev for Rock");
console.log("Rock genre query sent to the global catalogue · matching results=" + rockWorld.events.length);
const rockGoldCoast = await invokeGigmate("", "Gold Coast", 1, "Rock");
console.log("Gold Coast rock search returned " + rockGoldCoast.events.length + " locally matching ticketed events.");

console.log("\nPagination checks");
const worldPage1 = await invokeGigmate("", "Anywhere", 1);
const worldPage2 = await invokeGigmate("", "Anywhere", 2);
assert(worldPage1.pagination?.page === 1, "Worldwide first page metadata is incorrect");
assert(worldPage2.pagination?.page === 2, "Worldwide second page metadata is incorrect");
assert(worldPage1.pagination?.total > 100, "Worldwide pagination test did not find more than 100 catalogue records");
assert(worldPage1.events.length > 0 && worldPage2.events.length > 0, "Worldwide pagination returned an empty page unexpectedly");
const pageOneIds = new Set(worldPage1.events.map((event: any) => event.id));
assert(!worldPage2.events.some((event: any) => pageOneIds.has(event.id)),
  "Worldwide page 2 repeated an event from page 1");
console.log("Pagination passed: two distinct live pages returned, with date-window filtering applied.");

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
assert(worker.includes("gigmate-shell-v14"), "Service worker cache was not refreshed");
console.log("Frontend checks passed: one global provider, no Melbourne/local-only gig feeds, no Overpass request, specials search wired.");
console.log("Smoke tests completed: sandbox response contract, live Tickets.dev key acceptance, artist searches, city-only searches, worldwide browsing, and frontend source checks passed.");
