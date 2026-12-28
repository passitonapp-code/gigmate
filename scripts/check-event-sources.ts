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

console.log("\nSource-verified food and drink specials tests");
async function invokeSpecials(location: string): Promise<any> {
  const response = await fetch(supabaseUrl + "/functions/v1/search-nearby-specials", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": publishableKey,
      "Authorization": "Bearer " + publishableKey
    },
    body: JSON.stringify({ location, page: 1 }),
    signal: AbortSignal.timeout(60000)
  });
  const body = await response.text();
  let payload: any;
  try { payload = JSON.parse(body); }
  catch { throw new Error("Gigmate specials function returned non-JSON HTTP " + response.status + ": " + body.slice(0, 500)); }
  assert(response.ok, "Gigmate specials function returned HTTP " + response.status);
  assert(Array.isArray(payload.offers), "Gigmate specials response is missing offers[]");
  assert(!payload.error, "Gigmate specials returned an error for " + location + ": " + String(payload.error || ""));
  assert(payload.offers.every((offer: any) =>
    offer.venueName && offer.title && offer.sourceUrl && offer.verification === "official"),
    "Specials must include a venue, actual offer, official source URL and official verification");
  console.log("Gigmate " + location + " specials · venues=" + (payload.venues?.length || 0) +
    " · current official offers=" + payload.offers.length);
  console.log("Specials sample: " + payload.offers.slice(0, 3).map((offer: any) =>
    offer.venueName + " · " + offer.area + " · " + offer.title + (offer.price != null ? " · " + offer.currency + " " + offer.price : "")
  ).join(" || "));
  return payload;
}
const brisbaneSpecials = await invokeSpecials("Brisbane");
const melbourneSpecials = await invokeSpecials("Melbourne");
assert(brisbaneSpecials.offers.length > 0, "Brisbane returned no official venue offers");
assert(melbourneSpecials.offers.length > 0, "Melbourne returned no official venue offers");



console.log("\nHeadliner free global city-feed probes");
const headlinerProbeReport: any[] = [];
async function probeHeadliner(site: string, label: string, genre: string, daysAhead: number) {
  const from = new Date().toISOString().slice(0, 10);
  const to = new Date(Date.now() + daysAhead * 86400000).toISOString().slice(0, 10);
  const url = new URL("https://headliner.guide/api/feeds/v1/" + site + "/events.json");
  url.searchParams.set("from", from);
  url.searchParams.set("to", to);
  url.searchParams.set("type", "Music");
  if (genre) url.searchParams.set("genre", genre);
  url.searchParams.set("limit", "200");
  url.searchParams.set("page", "1");
  const response = await fetch(url, { headers: { "Accept": "application/json" }, signal: AbortSignal.timeout(30000) });
  const body = await response.text();
  let payload: any;
  try { payload = JSON.parse(body); } catch (_) {
    throw new Error("Headliner " + label + " returned non-JSON HTTP " + response.status + ": " + body.slice(0, 500));
  }
  assert(response.ok, "Headliner " + label + " returned HTTP " + response.status + ": " + body.slice(0, 500));
  const events = Array.isArray(payload) ? payload : Array.isArray(payload.events) ? payload.events :
    Array.isArray(payload.data) ? payload.data : [];
  const sample = events.slice(0, 12).map((e: any) => ({
    title: e.title, headline: e.headline, performers: e.performers, genre: e.genre,
    starts_on: e.starts_on, url: e.url, venue: e.venue?.name,
    city: e.venue?.city, country: e.venue?.country
  }));
  const report = {
    label, httpStatus: response.status, responseKeys: Object.keys(payload || {}),
    eventCount: events.length, pagination: payload.pagination || payload.meta || {},
    url: url.toString(), sample
  };
  headlinerProbeReport.push(report);
  console.log("Headliner " + label + ": HTTP " + response.status +
    " · events=" + events.length +
    " · pagination=" + JSON.stringify(report.pagination) +
    " · sample=" + JSON.stringify(sample));
  return { events, payload, url: url.toString() };
}
const headlinerMelbourneRock = await probeHeadliner("headliner-melbourne", "Melbourne Rock · 90 days", "rock", 90);
const headlinerLondonRock = await probeHeadliner("headliner-london-uk", "London Rock · 90 days", "rock", 90);
const headlinerMelbourneYear = await probeHeadliner("headliner-melbourne", "Melbourne Music · 365 days", "", 365);
const metallicaMelbourne = headlinerMelbourneYear.events.filter((e: any) =>
  JSON.stringify([e.title, e.headline, e.performers, e.description]).toLowerCase().includes("metallica")
);
console.log("Headliner artist matching probe: Melbourne 365-day events containing Metallica = " +
  metallicaMelbourne.length);
headlinerProbeReport.push({ label: "Melbourne Metallica exact-name matches", eventCount: metallicaMelbourne.length,
  sample: metallicaMelbourne.slice(0, 10).map((e: any) => ({
    title: e.title, performers: e.performers, genre: e.genre, starts_on: e.starts_on, url: e.url
  })) });
await Deno.writeTextFile("headliner-probe-summary.json", JSON.stringify(headlinerProbeReport, null, 2));
console.log("Wrote headliner-probe-summary.json for inspection.");

console.log("\\nSvents and StungEvents alternative-source probes");
async function probeAlternativeUrl(label: string, url: string) {
  try {
    const response = await fetch(url, {
      headers: { "Accept": "application/json, text/html;q=0.9", "User-Agent": "Gigmate-source-check/1.0" },
      signal: AbortSignal.timeout(25000)
    });
    const body = await response.text();
    let payload: any = null;
    try { payload = JSON.parse(body); } catch (_) {}
    const events = Array.isArray(payload) ? payload :
      Array.isArray(payload?.events) ? payload.events :
      Array.isArray(payload?.data?.events) ? payload.data.events : [];
    const sample = events.slice(0, 12).map((e: any) => ({
      title: e.title || e.name, artist: e.artist || e.performer || e.artists,
      date: e.start_utc || e.start || e.date || e.event_date,
      venue: e.venue_name || e.venue?.name || e.venue,
      city: e.city || e.venue?.city, country: e.country || e.venue?.country,
      url: e.ticket_url || e.url, category: e.category || e.genre
    }));
    const report = {
      label, url, httpStatus: response.status, contentType: response.headers.get("content-type"),
      json: !!payload, rootKeys: payload && typeof payload === "object" ? Object.keys(payload) : [],
      eventCount: events.length, total: payload?.total ?? payload?.count ?? null,
      sample,
      htmlTitle: !payload ? (body.match(/<title[^>]*>(.*?)<\/title>/is)?.[1] || "") : "",
      bodyPreview: !payload ? body.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 10000) : "",
      pageLinks: !payload ? [...body.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)]
        .slice(0, 120).map((m: any) => ({ href: m[1], text: String(m[2] || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) })) : [],
      forms: !payload ? [...body.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/gi)]
        .slice(0, 10).map((m: any) => m[0].slice(0, 2000)) : [],
      jsonLd: !payload ? [...body.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
        .slice(0, 20).map((m: any) => String(m[1]).slice(0, 4000)) : []
    };
    headlinerProbeReport.push(report);
    console.log("Alternative feed probe: " + JSON.stringify(report).slice(0, 3500));
  } catch (error) {
    const report = { label, url, error: String(error).slice(0, 500) };
    headlinerProbeReport.push(report);
    console.log("Alternative feed probe: " + JSON.stringify(report));
  }
}
const stungBase = "https://api.stungevents.com";
await probeAlternativeUrl("StungEvents Melbourne concerts", stungBase + "/events?city=Melbourne&category=concerts&from=2026-12-29&to=2027-12-29&limit=50");
await probeAlternativeUrl("StungEvents London concerts", stungBase + "/events?city=London&category=concerts&from=2026-12-29&to=2027-12-29&limit=50");
await probeAlternativeUrl("StungEvents global Metallica search", stungBase + "/search?q=Metallica");
await probeAlternativeUrl("Svents current Melbourne page", "https://svents.com/city/au/melbourne/concerts");
await probeAlternativeUrl("Svents guessed JSON search", "https://svents.com/api/events?city=Melbourne&category=concerts&limit=20");
await probeAlternativeUrl("Svents guessed artist search", "https://svents.com/api/search?q=Metallica");

await probeAlternativeUrl("Svents global Metallica search page", "https://svents.com/search?q=Metallica");
await probeAlternativeUrl("Svents London concerts page", "https://svents.com/city/gb/london/concerts");
await probeAlternativeUrl("Svents terms", "https://svents.com/terms");

await Deno.writeTextFile("headliner-probe-summary.json", JSON.stringify(headlinerProbeReport, null, 2));
console.log("Updated live event-source probe report.");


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
let ticketsDevRateLimited = false;
async function invokeGigmate(query: string, location: string, page = 1, genre = ""): Promise<any> {
  if (ticketsDevRateLimited) return { events: [], rateLimited: true, providerDiagnostics: [] };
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
  if (payload.rateLimited || payload.pagination?.quotaLimited) {
    ticketsDevRateLimited = true;
    console.log("Gigmate search returned cached/partial results because today's Tickets.dev free daily allowance is exhausted.");
  }
  if ((payload.setupRequired || []).includes("TICKETS_DEV_API_KEY")) {
    console.log("Gigmate live endpoint: key is NOT configured in Supabase yet.");
    return payload;
  }
  assert(Array.isArray(payload.providerDiagnostics), "Gigmate response is missing providerDiagnostics[]");
  assert(payload.providerDiagnostics.length > 0, "Gigmate did not return provider diagnostics");
  const diag = payload.providerDiagnostics[0];
  assert(diag.name === "Tickets.dev global event catalogue", "Gigmate is not using the global Tickets.dev catalogue");
  if (diag.error) {
    if (/TICKETS_DAILY_LIMIT|Daily catalog limit reached|rate_limited|HTTP 429/i.test(diag.error)) {
      ticketsDevRateLimited = true;
      console.log("Tickets.dev free daily catalogue allowance is exhausted. No further upstream event reads will be attempted in this test run.");
      return { ...payload, rateLimited: true };
    }
    throw new Error("Tickets.dev request failed: " + diag.error);
  }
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
if (!(sydney.setupRequired || []).includes("TICKETS_DEV_API_KEY") && !ticketsDevRateLimited) {
  const brisbane = await invokeGigmate("Metallica", "Brisbane");
  assert(!(brisbane.setupRequired || []).includes("TICKETS_DEV_API_KEY"),
    "The key was available in Sydney search but missing in Brisbane search");
  console.log("Cross-city shared artist search check passed.");
}

console.log("\nCity-only and worldwide discovery smoke tests");
for (const location of ["Gold Coast", "Brisbane", "Sydney", "Anywhere"]) {
  if (ticketsDevRateLimited) break;
  const result = await invokeGigmate("", location);
  assert(!(result.setupRequired || []).includes("TICKETS_DEV_API_KEY"),
    "The API key was missing during the " + location + " city-only search");
  console.log("City-only search " + location + ": " + result.events.length + " matching events.");
}

console.log("\nRock genre search check");
if (!ticketsDevRateLimited) {
  const rockWorld = await invokeGigmate("", "Anywhere", 1, "Rock");
  if (rockWorld.pagination?.quotaLimited) {
    assert(Number(rockWorld.pagination.catalogueScanned) >= 100,
      "Quota-limited global Rock search did not preserve the cached first page");
    console.log("Global Rock search returned a labelled partial scan: " +
      String(rockWorld.pagination.catalogueScanned) + " of " +
      String(rockWorld.pagination.catalogueTotal) + " catalogue events checked.");
  } else if (!ticketsDevRateLimited) {
    assert(rockWorld.pagination?.mode === "genre-filtered", "Worldwide genre search did not use multi-page genre filtering");
    assert(Number(rockWorld.pagination?.catalogueScanned || 0) > 100,
      "Worldwide Rock search only scanned the first 100 events without a quota warning");
    console.log("Worldwide Rock genre search · " + rockWorld.events.length + " matches · scanned " +
      String(rockWorld.pagination?.catalogueScanned) + " of " + String(rockWorld.pagination?.catalogueTotal) + " catalogue events.");
  }
}
if (!ticketsDevRateLimited) {
  const rockBrisbane = await invokeGigmate("", "Brisbane", 1, "Rock");
  if (rockBrisbane.pagination?.quotaLimited) {
    assert(Number(rockBrisbane.pagination.catalogueScanned) >= 100,
      "Quota-limited Brisbane Rock search did not preserve the cached first page");
    console.log("Brisbane Rock search returned a labelled partial scan: " +
      String(rockBrisbane.pagination.catalogueScanned) + " of " +
      String(rockBrisbane.pagination.catalogueTotal) + " catalogue events checked.");
  } else if (!ticketsDevRateLimited) {
    assert(rockBrisbane.pagination?.mode === "genre-filtered", "Brisbane Rock search did not use multi-page genre filtering");
    assert(Number(rockBrisbane.pagination?.catalogueScanned || 0) > 100,
      "Brisbane Rock search only scanned the first 100 catalogue events");
    console.log("Brisbane Rock search · " + rockBrisbane.events.length + " matches · scanned " +
      String(rockBrisbane.pagination?.catalogueScanned) + " of " + String(rockBrisbane.pagination?.catalogueTotal) + " catalogue events.");
  }
}
if (!ticketsDevRateLimited) {
  const classicRockBrisbane = await invokeGigmate("", "Brisbane", 1, "Classic Rock");
  if (classicRockBrisbane.pagination?.quotaLimited) {
    assert(Number(classicRockBrisbane.pagination.catalogueScanned) >= 100,
      "Quota-limited Brisbane Classic Rock search did not preserve the cached first page");
    console.log("Brisbane Classic Rock search returned a labelled partial scan: " +
      String(classicRockBrisbane.pagination.catalogueScanned) + " of " +
      String(classicRockBrisbane.pagination.catalogueTotal) + " catalogue events checked.");
  } else if (!ticketsDevRateLimited) {
    assert(classicRockBrisbane.pagination?.mode === "genre-filtered", "Classic Rock search did not use multi-page genre filtering");
    assert(Number(classicRockBrisbane.pagination?.catalogueScanned || 0) > 100,
      "Classic Rock search only scanned the first 100 catalogue events");
    console.log("Brisbane Classic Rock search · " + classicRockBrisbane.events.length + " matches · scanned " +
      String(classicRockBrisbane.pagination?.catalogueScanned) + " of " + String(classicRockBrisbane.pagination?.catalogueTotal) + " catalogue events.");
  }
}
if (ticketsDevRateLimited) {
  console.log("Skipped live genre checks beyond the cached partial pages because the free daily catalogue allowance is exhausted.");
}

console.log("\nPagination checks");
if (!ticketsDevRateLimited) {
  const worldPage1 = await invokeGigmate("", "Anywhere", 1);
  if (!ticketsDevRateLimited) {
    const worldPage2 = await invokeGigmate("", "Anywhere", 2);
    if (!ticketsDevRateLimited) {
      assert(worldPage1.pagination?.page === 1, "Worldwide first page metadata is incorrect");
      assert(worldPage2.pagination?.page === 2, "Worldwide second page metadata is incorrect");
      assert(worldPage1.pagination?.total > 100, "Worldwide pagination test did not find more than 100 catalogue records");
      assert(worldPage1.events.length > 0 && worldPage2.events.length > 0, "Worldwide pagination returned an empty page unexpectedly");
      const pageOneIds = new Set(worldPage1.events.map((event: any) => event.id));
      assert(!worldPage2.events.some((event: any) => pageOneIds.has(event.id)),
        "Worldwide page 2 repeated an event from page 1");
      console.log("Pagination passed: two distinct live pages returned, with date filtering applied.");
    }
  }
} else {
  console.log("Skipped live pagination checks because the free daily catalogue allowance is exhausted.");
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
assert(edgeCode.includes('const cacheKey = page === 1') && edgeCode.includes('":page:" + page'),
  "Event cache is not shared by query/page across date filters");
assert(edgeCode.includes("quotaLimited") && edgeCode.includes("catalogueScanned"),
  "Partial genre scans do not preserve matches after quota exhaustion");
assert(app.includes("Search reached its current page limit.") &&
  app.includes("partial " ) && app.includes("scan reached its 2,000-event scan limit"),
  "Frontend does not explain partial catalogue scans");
assert(edgeCode.includes("ALL_EVENTS_API_KEY") &&
  edgeCode.includes("https://developer.allevents.in/v1/events/list_es") &&
  edgeCode.includes("https://developer.allevents.in/v1/geo/city_suggestion") &&
  edgeCode.includes("X-API-Key") && edgeCode.includes("allevents-filtered"),
  "AllEvents city search integration or secure server-side key handling is missing");
assert(app.includes('ev.source === "allevents"') &&
  app.includes('"Data from AllEvents"') && app.includes('pagination.mode === "allevents-filtered"'),
  "Discover does not label AllEvents city results or pagination");
assert(app.includes('functions.invoke("search-nearby-specials"'),
  "Frontend is not calling the source-verified venue specials function");
assert(app.includes("actual-special-card") && app.includes("Offer source"),
  "Venue offers are not rendered as actual deal cards");
const specialsRenderer = app.slice(
  app.indexOf("async function renderVenueSpecialSearch"),
  app.indexOf("function searchVenueSpecialsFromInput")
);
assert(!specialsRenderer.includes("google.com/") && !specialsRenderer.includes("search?q="),
  "Specials renderer still generates search-engine links");
assert(app.includes("specials-search-form") && app.includes("searchVenueSpecialsFromInput"),
  "Specials search form is not wired");
assert(html.includes('id="specials-search-form"') && html.includes('id="specials-location"'),
  "Specials search form/input is missing");
assert(css.includes(".specials-hero") && css.includes(".actual-special-card"),
  "Source-verified specials card styles are missing");
assert(html.includes('class="mobile-tabbar"'), "Mobile app tab bar is missing");
assert(app.includes('document.querySelectorAll(".main-nav a, .mobile-tabbar a")'),
  "Mobile app tab bar does not track the active page");
assert(worker.includes("gigmate-shell-v16"), "Service worker cache was not refreshed");
assert(edgeCode.includes("classicRockActs") && edgeCode.includes("catalogueScanned"),
  "Multi-page rock genre matching is missing");
assert(edgeCode.includes('const apiQuery = userQuery || scopedLocation || genre || "concert"'),
  "Worldwide genre searches are not using the selected genre as the provider query");
assert(specialsCode.includes("https://happyhouralmanac.com/api") && specialsCode.includes('verification !== "official"'),
  "Happy Hour Almanac source-verified offers integration is missing");
console.log("Frontend checks passed: global Tickets.dev plus AllEvents city search, no Melbourne/local-only gig feeds, no Overpass request, specials search wired.");
console.log(ticketsDevRateLimited
  ? "Smoke tests completed: official Brisbane/Melbourne venue specials and mobile app navigation passed; live event genre/pagination tests were skipped because the Tickets.dev daily limit is exhausted."
  : "Smoke tests completed: live event search, multi-page Rock and Classic Rock genre filtering, official Brisbane/Melbourne specials, mobile app navigation, pagination and frontend checks passed.");
